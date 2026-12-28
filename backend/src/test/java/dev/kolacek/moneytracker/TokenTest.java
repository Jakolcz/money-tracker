package dev.kolacek.moneytracker;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.quarkus.test.common.QuarkusTestResourceLifecycleManager;
import io.quarkus.test.common.TestResourceScope;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.ValidatableResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.eclipse.microprofile.config.ConfigProvider;
import org.jose4j.jwk.JsonWebKey.OutputControlLevel;
import org.jose4j.jwk.JsonWebKeySet;
import org.jose4j.jwk.PublicJsonWebKey;
import org.jose4j.jwk.RsaJsonWebKey;
import org.jose4j.jwk.RsaJwkGenerator;
import org.jose4j.jws.AlgorithmIdentifiers;
import org.jose4j.jws.JsonWebSignature;
import org.jose4j.jwt.JwtClaims;
import org.jose4j.lang.JoseException;
import org.junit.jupiter.api.Test;

/** Sends real signed tokens. {@code @TestSecurity} would skip the check of signature, issuer and expiry. */
@QuarkusTest
@WithTestResource(value = TokenTest.LocalKeySet.class, scope = TestResourceScope.GLOBAL)
class TokenTest {

    private static final String ISSUER = "https://issuer.example.com";
    private static final int VALID = 5;
    // More than the 60 seconds of clock difference that the check tolerates.
    private static final int EXPIRED = -2;

    @Test
    void acceptsAValidToken() throws JoseException {
        callMe(trustedKey(), ISSUER, VALID).statusCode(200).body("userId", equalTo("user_test1"));
    }

    @Test
    void refusesAForeignIssuer() throws JoseException {
        callMe(trustedKey(), "https://other.example.com", VALID).statusCode(401);
    }

    @Test
    void refusesAForeignKey() throws JoseException {
        callMe(newKey(), ISSUER, VALID).statusCode(401);
    }

    @Test
    void refusesAnExpiredToken() throws JoseException {
        callMe(trustedKey(), ISSUER, EXPIRED).statusCode(401);
    }

    /** Nothing exists at this path. Without the central rule the answer would be 404. */
    @Test
    void requiresATokenEverywhereUnderApi() {
        given().when().get("/api/not-a-resource").then().statusCode(401);
    }

    private static ValidatableResponse callMe(RsaJsonWebKey key, String issuer, int expiresInMinutes)
            throws JoseException {
        JwtClaims claims = new JwtClaims();
        claims.setIssuer(issuer);
        claims.setSubject("user_test1");
        claims.setIssuedAtToNow();
        claims.setExpirationTimeMinutesInTheFuture(expiresInMinutes);

        JsonWebSignature token = new JsonWebSignature();
        token.setPayload(claims.toJson());
        token.setAlgorithmHeaderValue(AlgorithmIdentifiers.RSA_USING_SHA256);
        token.setKeyIdHeaderValue(key.getKeyId());
        token.setKey(key.getPrivateKey());
        return given().auth().oauth2(token.getCompactSerialization()).when().get("/api/me").then();
    }

    private static RsaJsonWebKey trustedKey() throws JoseException {
        String json = ConfigProvider.getConfig().getValue(LocalKeySet.PRIVATE_KEY, String.class);
        return (RsaJsonWebKey) PublicJsonWebKey.Factory.newPublicJwk(json);
    }

    private static RsaJsonWebKey newKey() throws JoseException {
        RsaJsonWebKey key = RsaJwkGenerator.generateJwk(2048);
        key.setKeyId("test-key");
        return key;
    }

    /** Stands in for Clerk: sets the same two variables as production, with a fresh key. */
    public static class LocalKeySet implements QuarkusTestResourceLifecycleManager {

        static final String PRIVATE_KEY = "test.private-key";

        private Path file;

        @Override
        public Map<String, String> start() {
            try {
                RsaJsonWebKey key = newKey();
                file = Files.createTempFile("jwks", ".json");
                Files.writeString(file, new JsonWebKeySet(key).toJson());
                return Map.of(
                        "CLERK_ISSUER", ISSUER,
                        "CLERK_JWKS_URL", file.toUri().toString(),
                        PRIVATE_KEY, key.toJson(OutputControlLevel.INCLUDE_PRIVATE));
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            } catch (JoseException e) {
                throw new IllegalStateException(e);
            }
        }

        @Override
        public void stop() {
            try {
                Files.deleteIfExists(file);
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
    }
}
