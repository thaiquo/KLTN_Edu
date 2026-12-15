package iuh.fit.ai_service.config;

import iuh.fit.ai_service.config.security.CookieJwtAuthenticationFilter;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.IOException;
import java.util.List;

@Configuration
public class SecurityConfig {
    private final CookieJwtAuthenticationFilter jwtAuthenticationFilter;
    private final CorsOriginProperties corsOriginProperties;

    public SecurityConfig(
            CookieJwtAuthenticationFilter jwtAuthenticationFilter,
            CorsOriginProperties corsOriginProperties
    ) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.corsOriginProperties = corsOriginProperties;
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf
                        .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler())
                        .ignoringRequestMatchers("/api/ai/chat", "/api/ai/internal/community/moderate",
                                "/api/ai/internal/community/rewrite")
                        .ignoringRequestMatchers(request -> request.getHeader("Authorization") != null
                                && request.getHeader("Authorization").startsWith("Bearer ")
                                && java.util.Arrays.stream(request.getCookies() == null ? new jakarta.servlet.http.Cookie[0] : request.getCookies())
                                .noneMatch(cookie -> "access_token".equals(cookie.getName())))
                )
                .httpBasic(httpBasic -> httpBasic.disable())
                .formLogin(formLogin -> formLogin.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exception -> exception
                        .authenticationEntryPoint((request, response, authException) ->
                                writeSecurityError(response, HttpServletResponse.SC_UNAUTHORIZED, "Authentication is required"))
                        .accessDeniedHandler((request, response, accessDeniedException) ->
                                writeSecurityError(response, HttpServletResponse.SC_FORBIDDEN, accessDeniedException.getMessage()))
                )
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/ai/health").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/ai/chat").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/ai/chat/knowledge-status").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/ai/internal/community/moderate").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/ai/internal/community/rewrite").permitAll()
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/ai/matching/analyze").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/ai/matching/ground").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/ai/matching/tutors").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/ai/classes/analyze").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/ai/classes/ground").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/ai/classes/match").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/ai/learning-copilot/lesson-draft").hasRole("TUTOR")
                        .requestMatchers(HttpMethod.POST, "/api/ai/learning-copilot/homework-feedback-draft").hasRole("TUTOR")
                        .requestMatchers("/api/ai/semantic/**").hasAnyRole("STAFF", "ADMIN")
                        .requestMatchers("/api/ai/admin/chatbot-knowledge/**").hasRole("ADMIN")
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(corsOriginProperties.getAllowedOriginPatterns());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);
        configuration.setExposedHeaders(List.of("Set-Cookie"));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    private void writeSecurityError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"status\":" + status + ",\"message\":\"" + sanitize(message) + "\"}");
    }

    private String sanitize(String message) {
        if (message == null || message.isBlank()) {
            return "Request was rejected by security";
        }
        return message.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
