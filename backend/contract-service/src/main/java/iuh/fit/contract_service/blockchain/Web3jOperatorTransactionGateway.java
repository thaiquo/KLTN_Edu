package iuh.fit.contract_service.blockchain;

import iuh.fit.contract_service.config.OperatorSignerProperties;
import org.web3j.crypto.Credentials;
import org.web3j.crypto.Hash;
import org.web3j.crypto.RawTransaction;
import org.web3j.crypto.TransactionEncoder;
import org.web3j.protocol.Web3j;
import org.web3j.protocol.core.DefaultBlockParameterName;
import org.web3j.protocol.core.methods.response.EthBlockNumber;
import org.web3j.protocol.core.methods.response.EthBlock;
import org.web3j.protocol.core.methods.response.EthGetTransactionCount;
import org.web3j.protocol.core.methods.response.EthGetTransactionReceipt;
import org.web3j.protocol.core.methods.response.EthGasPrice;
import org.web3j.protocol.core.methods.response.EthSendTransaction;
import org.web3j.utils.Numeric;

import java.io.IOException;
import java.math.BigInteger;
import java.util.Locale;
import java.util.Optional;

public class Web3jOperatorTransactionGateway implements OperatorTransactionGateway {
    private static final BigInteger BPS_DENOMINATOR = BigInteger.valueOf(10_000L);
    private final Web3j web3j;
    private final Credentials credentials;
    private final OperatorSignerProperties properties;

    public Web3jOperatorTransactionGateway(
            Web3j web3j,
            Credentials credentials,
            OperatorSignerProperties properties) {
        this.web3j = web3j;
        this.credentials = credentials;
        this.properties = properties;
    }

    @Override
    public PreparedOperatorTransaction prepare(
            long chainId,
            String fromAddress,
            String toAddress,
            String calldata) {
        if (!credentials.getAddress().equalsIgnoreCase(fromAddress)
                || !properties.getAddress().equalsIgnoreCase(fromAddress)) {
            throw new OperatorTransactionException("Intent fromAddress is not the configured operator");
        }
        try {
            var chain = web3j.ethChainId().send();
            requireNoError(chain.hasError(), chain.getError() == null
                    ? null : chain.getError().getMessage(), "eth_chainId");
            if (!BigInteger.valueOf(chainId).equals(chain.getChainId())) {
                throw new OperatorTransactionException("RPC chain does not match transaction chainId");
            }
            var simulation = web3j.ethCall(
                    org.web3j.protocol.core.methods.request.Transaction.createEthCallTransaction(
                            fromAddress, toAddress, calldata), DefaultBlockParameterName.PENDING).send();
            requireNoError(simulation.hasError(), simulation.getError() == null
                    ? null : simulation.getError().getMessage(), "Operator preflight eth_call");
            if (simulation.isReverted()) {
                throw new OperatorTransactionException("Operator preflight reverted: " + simulation.getRevertReason());
            }
            EthGetTransactionCount nonceResponse = web3j.ethGetTransactionCount(
                    fromAddress, DefaultBlockParameterName.PENDING).send();
            EthGasPrice gasPriceResponse = web3j.ethGasPrice().send();
            EthBlock latestBlockResponse = web3j.ethGetBlockByNumber(
                    DefaultBlockParameterName.LATEST, false).send();
            requireNoError(nonceResponse.hasError(), nonceResponse.getError() == null
                    ? null : nonceResponse.getError().getMessage(), "eth_getTransactionCount");
            requireNoError(gasPriceResponse.hasError(), gasPriceResponse.getError() == null
                    ? null : gasPriceResponse.getError().getMessage(), "eth_gasPrice");
            requireNoError(latestBlockResponse.hasError(), latestBlockResponse.getError() == null
                    ? null : latestBlockResponse.getError().getMessage(), "eth_getBlockByNumber");

            BigInteger baseFee = latestBlockResponse.getBlock() == null
                    ? null : latestBlockResponse.getBlock().getBaseFeePerGas();
            if (baseFee == null || baseFee.signum() < 0) {
                throw new OperatorTransactionException("Latest block does not expose an EIP-1559 base fee");
            }

            BigInteger feeCap = properties.getMaxFeePerGasCapWei();
            if (feeCap.compareTo(baseFee) <= 0) {
                throw new OperatorTransactionException("Configured operator max fee cap is not above the current base fee");
            }
            BigInteger suggestedPriorityFee = suggestedPriorityFee(baseFee, gasPriceResponse.getGasPrice());
            BigInteger priorityFee = suggestedPriorityFee.max(properties.getMinPriorityFeePerGasWei());
            priorityFee = priorityFee.min(feeCap.subtract(baseFee));
            BigInteger maxFee = baseFee
                    .multiply(BigInteger.valueOf(properties.getBaseFeeMultiplierBps()))
                    .add(BPS_DENOMINATOR.subtract(BigInteger.ONE))
                    .divide(BPS_DENOMINATOR)
                    .add(priorityFee)
                    .min(feeCap);

            BigInteger nonce = nonceResponse.getTransactionCount();
            RawTransaction rawTransaction = RawTransaction.createTransaction(
                    chainId,
                    nonce,
                    BigInteger.valueOf(properties.getGasLimit()),
                    toAddress,
                    BigInteger.ZERO,
                    calldata,
                    priorityFee,
                    maxFee);
            String signed = Numeric.toHexString(TransactionEncoder.signMessage(rawTransaction, chainId, credentials));
            return new PreparedOperatorTransaction(nonce, Hash.sha3(signed), signed);
        } catch (IOException exception) {
            String detail = exception.getMessage() != null ? exception.getMessage() : exception.getClass().getSimpleName();
            throw new OperatorTransactionException("Cannot prepare operator transaction: " + detail, exception);
        }
    }

    private BigInteger suggestedPriorityFee(BigInteger baseFee, BigInteger legacyGasPrice) {
        try {
            var response = web3j.ethMaxPriorityFeePerGas().send();
            if (!response.hasError() && response.getMaxPriorityFeePerGas() != null
                    && response.getMaxPriorityFeePerGas().signum() >= 0) {
                return response.getMaxPriorityFeePerGas();
            }
        } catch (IOException ignored) {
            // eth_gasPrice remains a safe compatibility fallback for this optional quote.
        }
        if (legacyGasPrice == null) {
            return BigInteger.ZERO;
        }
        return legacyGasPrice.subtract(baseFee).max(BigInteger.ZERO);
    }

    @Override
    public String broadcast(PreparedOperatorTransaction transaction) {
        try {
            EthSendTransaction response = web3j.ethSendRawTransaction(transaction.signedRawTransaction()).send();
            if (response.hasError() && isAlreadyKnown(response.getError().getMessage())) {
                return transaction.transactionHash();
            }
            requireNoError(response.hasError(), response.getError() == null
                    ? null : response.getError().getMessage(), "eth_sendRawTransaction");
            return response.getTransactionHash();
        } catch (IOException exception) {
            String detail = exception.getMessage() != null ? exception.getMessage() : exception.getClass().getSimpleName();
            throw new OperatorTransactionException("Operator broadcast result is uncertain: " + detail, exception);
        }
    }

    @Override
    public Optional<BlockchainTransactionReceipt> findReceipt(String transactionHash) {
        try {
            EthGetTransactionReceipt response = web3j.ethGetTransactionReceipt(transactionHash).send();
            requireNoError(response.hasError(), response.getError() == null
                    ? null : response.getError().getMessage(), "eth_getTransactionReceipt");
            return response.getTransactionReceipt().map(receipt -> new BlockchainTransactionReceipt(
                    receipt.getTransactionHash(),
                    receipt.isStatusOK(),
                    receipt.getBlockNumber().longValueExact(),
                    receipt.getBlockHash()));
        } catch (IOException exception) {
            String detail = exception.getMessage() != null ? exception.getMessage() : exception.getClass().getSimpleName();
            throw new OperatorTransactionException("Cannot read operator transaction receipt: " + detail, exception);
        }
    }

    @Override
    public BigInteger latestBlockNumber() {
        try {
            EthBlockNumber response = web3j.ethBlockNumber().send();
            requireNoError(response.hasError(), response.getError() == null
                    ? null : response.getError().getMessage(), "eth_blockNumber");
            return response.getBlockNumber();
        } catch (IOException exception) {
            String detail = exception.getMessage() != null ? exception.getMessage() : exception.getClass().getSimpleName();
            throw new OperatorTransactionException("Cannot read latest block number: " + detail, exception);
        }
    }

    private static void requireNoError(boolean hasError, String message, String method) {
        if (hasError) {
            throw new OperatorTransactionException(method + " failed: " + message);
        }
    }

    private static boolean isAlreadyKnown(String message) {
        if (message == null) {
            return false;
        }
        String normalized = message.toLowerCase(Locale.ROOT);
        return normalized.contains("already known") || normalized.contains("already imported");
    }
}
