package dev.kolacek.moneytracker.budget;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record BudgetItemRequest(
        @NotNull @Size(max = 100) @Pattern(regexp = NO_NUL) @Pattern(regexp = "(?s)(?!" + BLANK + "\\z).*") String name,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin(BudgetRequest.MIN) @DecimalMax(BudgetRequest.MAX)
                BigDecimal amount,
        @NotNull Boolean weekly,
        @NotNull Boolean paid,
        @Schema(nullable = true) @Size(max = 500) @Pattern(regexp = NO_NUL) String note) {

    /** Only characters that show nothing: also non-breaking and zero-width spaces, unlike {@link String#isBlank()}. */
    static final String BLANK = "[\\p{IsWhite_Space}\\p{Cc}\\p{Cf}]*";

    /** Postgres cannot store this character. */
    private static final String NO_NUL = "[^\\x00]*";
}
