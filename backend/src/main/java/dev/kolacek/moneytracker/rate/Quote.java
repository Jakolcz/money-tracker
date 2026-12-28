package dev.kolacek.moneytracker.rate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;

/** What a source said about the price of one unit in CZK. Anything that makes no sense is an exception. */
record Quote(BigDecimal czk, Instant validAt) {

    /** The limits of {@code rate.czk}. Dividing a number with an absurd exponent could take minutes. */
    private static final BigDecimal MIN = new BigDecimal("0.00000001");

    private static final BigDecimal MAX = new BigDecimal("9999999999");

    /** A source's clock may be a little ahead. */
    private static final Duration TOLERANCE = Duration.ofHours(1);

    static Quote of(BigDecimal price, int units, Instant validAt) {
        require(price.compareTo(MIN) >= 0 && price.compareTo(MAX) <= 0, "price " + price);
        require(units > 0, "price of " + units + " units");
        // Every later rate would look older than this one, so it would stay for ever.
        require(validAt.isBefore(Instant.now().plus(TOLERANCE)), "valid at " + validAt);
        return new Quote(price.divide(BigDecimal.valueOf(units), MIN.scale(), RoundingMode.HALF_UP), validAt);
    }

    static void require(boolean valid, String problem) {
        if (!valid) {
            throw new IllegalArgumentException(problem);
        }
    }
}
