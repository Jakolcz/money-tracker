package dev.kolacek.moneytracker;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;

import io.quarkus.test.common.TestResourceScope;
import io.quarkus.test.common.WithTestResource;
import io.quarkus.test.junit.QuarkusTest;
import io.restassured.response.ValidatableResponse;
import org.jose4j.jwk.RsaJsonWebKey;
import org.jose4j.lang.JoseException;
import org.junit.jupiter.api.Test;

/** Sends real signed tokens. {@code @TestSecurity} would skip the check of signature, issuer and expiry. */
@QuarkusTest
@WithTestResource(value = TestTokens.LocalKeySet.class, scope = TestResourceScope.GLOBAL)
class TokenTest {

    // More than the 60 seconds of clock difference that the check tolerates.
    private static final int EXPIRED = -2;

    @Test
    void acceptsAValidToken() throws JoseException {
        callMe(TestTokens.trustedKey(), TestTokens.ISSUER, TestTokens.VALID)
                .statusCode(200)
                .body("userId", equalTo("user_test1"));
    }

    @Test
    void refusesAForeignIssuer() throws JoseException {
        callMe(TestTokens.trustedKey(), "https://other.example.com", TestTokens.VALID).statusCode(401);
    }

    @Test
    void refusesAForeignKey() throws JoseException {
        callMe(TestTokens.newKey(), TestTokens.ISSUER, TestTokens.VALID).statusCode(401);
    }

    @Test
    void refusesAnExpiredToken() throws JoseException {
        callMe(TestTokens.trustedKey(), TestTokens.ISSUER, EXPIRED).statusCode(401);
    }

    /** Nothing exists at this path. Without the central rule the answer would be 404. */
    @Test
    void requiresATokenEverywhereUnderApi() {
        given().when().get("/api/not-a-resource").then().statusCode(401);
    }

    private static ValidatableResponse callMe(RsaJsonWebKey key, String issuer, int expiresInMinutes)
            throws JoseException {
        String token = TestTokens.sign(key, issuer, "user_test1", expiresInMinutes);
        return given().auth().oauth2(token).when().get("/api/me").then();
    }
}
