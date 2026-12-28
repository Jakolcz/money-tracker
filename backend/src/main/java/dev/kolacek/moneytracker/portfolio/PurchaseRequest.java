package dev.kolacek.moneytracker.portfolio;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.OptBoolean;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

record PurchaseRequest(
        // Otherwise a date with a time is accepted and cut, which can be a different day than in Prague.
        @NotNull @JsonFormat(lenient = OptBoolean.FALSE) LocalDate date,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin("0.01") @DecimalMax("999999999999.99") BigDecimal czk,
        @NotNull @Digits(integer = 10, fraction = 8) @DecimalMin("0.00000001") @DecimalMax(PortfolioItemRequest.MAX)
                BigDecimal quantity) {}
