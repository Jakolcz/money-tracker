package dev.kolacek.moneytracker.rate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class QuoteTest {

    private static final Instant NOW = Instant.now();

    @Test
    void isThePriceOfOneUnit() {
        assertEquals(new BigDecimal("25.00000000"), quote("25", 1).czk());
        assertEquals(new BigDecimal("0.06000000"), quote("6.000", 100).czk());
        assertEquals(new BigDecimal("0.66666667"), quote("2", 3).czk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "10000000000", "1e500000000", "1e2147483647", "1e-2147483647"})
    void refusesAPriceThatMakesNoSense(String price) {
        assertThrows(IllegalArgumentException.class, () -> quote(price, 1));
    }

    @ParameterizedTest
    @ValueSource(ints = {0, -1})
    void refusesAPriceOfNoUnits(int units) {
        assertThrows(IllegalArgumentException.class, () -> quote("25", units));
    }

    /** It would otherwise block all rates that come until then. */
    @Test
    void refusesARateFromTheFuture() {
        Instant tomorrow = NOW.plus(Duration.ofDays(1));
        assertThrows(IllegalArgumentException.class, () -> Quote.of(BigDecimal.TEN, 1, tomorrow));
    }

    private static Quote quote(String price, int units) {
        return Quote.of(new BigDecimal(price), units, NOW);
    }
}
