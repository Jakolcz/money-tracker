package dev.kolacek.moneytracker;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

@QuarkusTest
class StartupTest {

    @Inject
    Flyway flyway;

    @Test
    void appliesAllMigrationsAtStart() {
        assertTrue(flyway.info().applied().length > 0);
        assertEquals(0, flyway.info().pending().length);
    }
}
