package iuh.fit.contract_service.blockchain;

import iuh.fit.contract_service.config.OperatorSignerProperties;
import org.junit.jupiter.api.Test;
import org.web3j.crypto.Credentials;
import org.web3j.crypto.TransactionDecoder;
import org.web3j.crypto.transaction.type.Transaction1559;
import org.web3j.crypto.transaction.type.TransactionType;
import org.web3j.protocol.Web3j;
import org.web3j.protocol.core.Response;
import org.web3j.protocol.core.methods.response.EthCall;
import org.web3j.protocol.core.methods.response.EthBlock;
import org.web3j.protocol.core.methods.response.EthChainId;
import org.web3j.protocol.core.methods.response.EthGasPrice;
import org.web3j.protocol.core.methods.response.EthGetTransactionCount;
import org.web3j.protocol.core.methods.response.EthMaxPriorityFeePerGas;
import org.web3j.protocol.core.methods.response.EthSendTransaction;

import java.math.BigInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class OperatorPreflightTest {
    @Test void signsEip1559WithConfiguredPriorityFloorAndBaseFeeHeadroom() throws Exception {
        Web3j rpc = mock(Web3j.class, RETURNS_DEEP_STUBS);
        EthChainId chain = response(new EthChainId(), "0xaa36a7");
        EthCall simulation = response(new EthCall(), "0x");
        EthGetTransactionCount nonce = response(new EthGetTransactionCount(), "0x7");
        EthGasPrice gasPrice = response(new EthGasPrice(), "0x6e");
        EthMaxPriorityFeePerGas priority = response(new EthMaxPriorityFeePerGas(), "0x1");
        EthBlock latestBlock = latestBlock("0x64");
        when(rpc.ethChainId().send()).thenReturn(chain);
        when(rpc.ethCall(any(), any()).send()).thenReturn(simulation);
        when(rpc.ethGetTransactionCount(anyString(), any()).send()).thenReturn(nonce);
        when(rpc.ethGasPrice().send()).thenReturn(gasPrice);
        when(rpc.ethMaxPriorityFeePerGas().send()).thenReturn(priority);
        when(rpc.ethGetBlockByNumber(any(), eq(false)).send()).thenReturn(latestBlock);

        var credentials = Credentials.create("1");
        var properties = new OperatorSignerProperties();
        properties.setAddress(credentials.getAddress());
        properties.setGasLimit(150_000);
        properties.setMinPriorityFeePerGasWei(BigInteger.valueOf(10_000_000L));
        properties.setBaseFeeMultiplierBps(20_000);
        properties.setMaxFeePerGasCapWei(BigInteger.valueOf(5_000_000_000L));
        var gateway = new Web3jOperatorTransactionGateway(rpc, credentials, properties);

        var prepared = gateway.prepare(11_155_111L, credentials.getAddress(), credentials.getAddress(), "0x1234");
        var decoded = TransactionDecoder.decode(prepared.signedRawTransaction());
        assertEquals(TransactionType.EIP1559, decoded.getType());
        assertEquals(BigInteger.valueOf(7), decoded.getNonce());
        assertEquals(BigInteger.valueOf(150_000), decoded.getGasLimit());
        var eip1559 = (Transaction1559) decoded.getTransaction();
        assertEquals(BigInteger.valueOf(10_000_000L), eip1559.getMaxPriorityFeePerGas());
        assertEquals(BigInteger.valueOf(10_000_200L), eip1559.getMaxFeePerGas());
    }

    @Test void capsEip1559FeesWithoutCreatingAnInvalidPriorityFee() throws Exception {
        Web3j rpc = mock(Web3j.class, RETURNS_DEEP_STUBS);
        when(rpc.ethChainId().send()).thenReturn(response(new EthChainId(), "0xaa36a7"));
        when(rpc.ethCall(any(), any()).send()).thenReturn(response(new EthCall(), "0x"));
        when(rpc.ethGetTransactionCount(anyString(), any()).send())
                .thenReturn(response(new EthGetTransactionCount(), "0x8"));
        when(rpc.ethGasPrice().send()).thenReturn(response(new EthGasPrice(), "0x4b0"));
        when(rpc.ethMaxPriorityFeePerGas().send())
                .thenReturn(response(new EthMaxPriorityFeePerGas(), "0x3e8"));
        when(rpc.ethGetBlockByNumber(any(), eq(false)).send()).thenReturn(latestBlock("0xc8"));

        var credentials = Credentials.create("1");
        var properties = new OperatorSignerProperties();
        properties.setAddress(credentials.getAddress());
        properties.setMinPriorityFeePerGasWei(BigInteger.ONE);
        properties.setMaxFeePerGasCapWei(BigInteger.valueOf(500));
        var gateway = new Web3jOperatorTransactionGateway(rpc, credentials, properties);

        var decoded = TransactionDecoder.decode(gateway.prepare(
                11_155_111L, credentials.getAddress(), credentials.getAddress(), "0x").signedRawTransaction());
        var eip1559 = (Transaction1559) decoded.getTransaction();
        assertEquals(BigInteger.valueOf(300), eip1559.getMaxPriorityFeePerGas());
        assertEquals(BigInteger.valueOf(500), eip1559.getMaxFeePerGas());
    }

    @Test void failsClosedWhenConfiguredFeeCapCannotCoverCurrentBaseFee() throws Exception {
        Web3j rpc = mock(Web3j.class, RETURNS_DEEP_STUBS);
        when(rpc.ethChainId().send()).thenReturn(response(new EthChainId(), "0xaa36a7"));
        when(rpc.ethCall(any(), any()).send()).thenReturn(response(new EthCall(), "0x"));
        when(rpc.ethGetTransactionCount(anyString(), any()).send())
                .thenReturn(response(new EthGetTransactionCount(), "0x9"));
        when(rpc.ethGasPrice().send()).thenReturn(response(new EthGasPrice(), "0x64"));
        when(rpc.ethGetBlockByNumber(any(), eq(false)).send()).thenReturn(latestBlock("0x64"));

        var credentials = Credentials.create("1");
        var properties = new OperatorSignerProperties();
        properties.setAddress(credentials.getAddress());
        properties.setMaxFeePerGasCapWei(BigInteger.valueOf(100));
        var gateway = new Web3jOperatorTransactionGateway(rpc, credentials, properties);

        var exception = assertThrows(OperatorTransactionException.class, () -> gateway.prepare(
                11_155_111L, credentials.getAddress(), credentials.getAddress(), "0x"));
        assertTrue(exception.getMessage().contains("max fee cap"));
        verify(rpc, never()).ethMaxPriorityFeePerGas();
    }

    @Test void rejectsWrongNetworkBeforeSigning() throws Exception {
        Web3j rpc = mock(Web3j.class, RETURNS_DEEP_STUBS);
        EthChainId chain = new EthChainId(); chain.setResult("0x1");
        when(rpc.ethChainId().send()).thenReturn(chain);
        var credentials = Credentials.create("1");
        var properties = new OperatorSignerProperties(); properties.setAddress(credentials.getAddress());
        var gateway = new Web3jOperatorTransactionGateway(rpc, credentials, properties);
        assertThrows(OperatorTransactionException.class,
                () -> gateway.prepare(11155111, credentials.getAddress(), credentials.getAddress(), "0x"));
        verify(rpc, never()).ethSendRawTransaction(anyString());
        verify(rpc, never()).ethGetTransactionCount(anyString(), any());
    }

    @Test void rejectsRevertingCallBeforeAllocatingNonceOrBroadcasting() throws Exception {
        Web3j rpc = mock(Web3j.class, RETURNS_DEEP_STUBS);
        EthChainId chain = new EthChainId(); chain.setResult("0xaa36a7");
        when(rpc.ethChainId().send()).thenReturn(chain);
        EthCall call = new EthCall(); call.setError(new Response.Error(3, "execution reverted"));
        when(rpc.ethCall(any(), any()).send()).thenReturn(call);
        var credentials = Credentials.create("1");
        var properties = new OperatorSignerProperties(); properties.setAddress(credentials.getAddress());
        var gateway = new Web3jOperatorTransactionGateway(rpc, credentials, properties);
        assertThrows(OperatorTransactionException.class,
                () -> gateway.prepare(11155111, credentials.getAddress(), credentials.getAddress(), "0x"));
        verify(rpc, never()).ethGetTransactionCount(anyString(), any());
        verify(rpc, never()).ethSendRawTransaction(anyString());
    }

    @Test void treatsAlreadyKnownSignedTransactionAsSuccessfulBroadcast() throws Exception {
        Web3j rpc = mock(Web3j.class, RETURNS_DEEP_STUBS);
        EthSendTransaction response = new EthSendTransaction();
        response.setError(new Response.Error(-32000, "already known"));
        when(rpc.ethSendRawTransaction("0xsigned").send()).thenReturn(response);
        var credentials = Credentials.create("1");
        var properties = new OperatorSignerProperties(); properties.setAddress(credentials.getAddress());
        var gateway = new Web3jOperatorTransactionGateway(rpc, credentials, properties);
        var transaction = new PreparedOperatorTransaction(
                BigInteger.ONE, "0xexpectedhash", "0xsigned");

        assertEquals("0xexpectedhash", gateway.broadcast(transaction));
    }

    private static EthBlock latestBlock(String baseFeeHex) {
        EthBlock.Block block = new EthBlock.Block();
        block.setBaseFeePerGas(baseFeeHex);
        EthBlock response = new EthBlock();
        response.setResult(block);
        return response;
    }

    private static <T extends Response<String>> T response(T response, String value) {
        response.setResult(value);
        return response;
    }
}
