package dev.kolacek.moneytracker.history;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.OptBoolean;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

record GoalRequest(
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin("0.01") @DecimalMax(SnapshotRequest.MAX)
                BigDecimal amount,
        // Otherwise a date with a time is accepted and cut, which can be a different day than in Prague.
        @NotNull @JsonFormat(lenient = OptBoolean.FALSE) LocalDate targetDate) {}
