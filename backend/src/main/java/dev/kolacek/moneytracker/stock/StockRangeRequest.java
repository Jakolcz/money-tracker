package dev.kolacek.moneytracker.stock;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.OptBoolean;
import dev.kolacek.moneytracker.UserText;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record StockRangeRequest(
        @NotNull @Pattern(regexp = "[A-Z0-9][A-Z0-9.-]{0,14}") String ticker,
        @NotNull @Pattern(regexp = "[A-Z]{3}") String currency,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin(MIN) @DecimalMax(MAX) BigDecimal expensiveAbove,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin(MIN) @DecimalMax(MAX) BigDecimal reasonableFrom,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin(MIN) @DecimalMax(MAX) BigDecimal attractiveFrom,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin(MIN) @DecimalMax(MAX) BigDecimal veryAttractiveFrom,
        @Schema(nullable = true) @Digits(integer = 12, fraction = 2) @DecimalMin(MIN) @DecimalMax(MAX)
                BigDecimal price,
        // Otherwise a date with a time is accepted and cut, which can be a different day than in Prague.
        @NotNull @JsonFormat(lenient = OptBoolean.FALSE) LocalDate date,
        @Schema(nullable = true) @Size(max = 500) @Pattern(regexp = UserText.NO_NUL) String note) {

    // Next to @Digits, which lets through exponents near the limit of int.
    private static final String MIN = "0.01";
    private static final String MAX = "999999999999.99";

    /** Otherwise some of the ranges would be empty. */
    boolean limitsGoDown() {
        return expensiveAbove.compareTo(reasonableFrom) > 0
                && reasonableFrom.compareTo(attractiveFrom) > 0
                && attractiveFrom.compareTo(veryAttractiveFrom) > 0;
    }
}
