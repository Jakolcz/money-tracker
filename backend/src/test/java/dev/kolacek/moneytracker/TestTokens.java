package dev.kolacek.moneytracker;

import static io.restassured.RestAssured.given;

import io.quarkus.test.common.QuarkusTestResourceLifecycleManager;
import io.restassured.http.ContentType;
import io.restassured.specification.RequestSpecification;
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

/** Real signed tokens, so that one test can call the API as several users. */
public final class TestTokens {

    static final String ISSUER = "https://issuer.example.com";
    static final int VALID = 5;

    private TestTokens() {}

    /** A JSON request of this user. */
    public static RequestSpecification as(String userId) {
        return given().auth().oauth2(forUser(userId)).contentType(ContentType.JSON).when();
    }

    public static String forUser(String userId) {
        try {
            return sign(trustedKey(), ISSUER, userId, VALID);
        } catch (JoseException e) {
            throw new IllegalStateException(e);
        }
    }

    static String sign(RsaJsonWebKey key, String issuer, String userId, int expiresInMinutes) throws JoseException {
        JwtClaims claims = new JwtClaims();
        claims.setIssuer(issuer);
        claims.setSubject(userId);
        claims.setIssuedAtToNow();
        claims.setExpirationTimeMinutesInTheFuture(expiresInMinutes);

        JsonWebSignature token = new JsonWebSignature();
        token.setPayload(claims.toJson());
        token.setAlgorithmHeaderValue(AlgorithmIdentifiers.RSA_USING_SHA256);
        token.setKeyIdHeaderValue(key.getKeyId());
        token.setKey(key.getPrivateKey());
        return token.getCompactSerialization();
    }

    static RsaJsonWebKey trustedKey() throws JoseException {
        String json = ConfigProvider.getConfig().getValue(LocalKeySet.PRIVATE_KEY, String.class);
        return (RsaJsonWebKey) PublicJsonWebKey.Factory.newPublicJwk(json);
    }

    static RsaJsonWebKey newKey() throws JoseException {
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
