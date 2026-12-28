package dev.kolacek.moneytracker;

import static io.restassured.RestAssured.given;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;

import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.quarkus.test.security.jwt.Claim;
import io.quarkus.test.security.jwt.JwtSecurity;
import org.junit.jupiter.api.Test;

@QuarkusTest
class MeResourceTest {

    @Test
    void refusesARequestWithoutAToken() {
        given().when().get("/api/me").then().statusCode(401).header("Cache-Control", equalTo("no-store"));
    }

    @Test
    void refusesAnInvalidToken() {
        given().auth().oauth2("not-a-token").when().get("/api/me").then().statusCode(401);
    }

    @Test
    @TestSecurity(user = "test-user")
    @JwtSecurity(claims = @Claim(key = "sub", value = "user_test1"))
    void returnsTheSubjectOfTheToken() {
        given()
                .when()
                .get("/api/me")
                .then()
                .statusCode(200)
                .header("Cache-Control", equalTo("no-store"))
                .body("userId", equalTo("user_test1"));
    }

    @Test
    void allowsAPreflightFromTheFrontend() {
        preflight("http://localhost:5173", 200, "http://localhost:5173");
    }

    @Test
    void refusesAPreflightFromAnotherOrigin() {
        preflight("https://example.com", 403, null);
    }

    private static void preflight(String origin, int status, String allowedOrigin) {
        given()
                .header("Origin", origin)
                .header("Access-Control-Request-Method", "PUT")
                .header("Access-Control-Request-Headers", "authorization,content-type")
                .when()
                .options("/api/me")
                .then()
                .statusCode(status)
                .header("Access-Control-Allow-Origin", allowedOrigin == null ? nullValue() : equalTo(allowedOrigin))
                .header("Access-Control-Allow-Credentials", not(equalTo("true")));
    }
}
