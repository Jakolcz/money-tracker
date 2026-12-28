package dev.kolacek.moneytracker.portfolio;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;

record PurchaseRequest(
        @NotNull LocalDate date,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin("0.01") @DecimalMax("999999999999.99") BigDecimal czk,
        @NotNull @Digits(integer = 10, fraction = 8) @DecimalMin("0.00000001") @DecimalMax(PortfolioItemRequest.MAX)
                BigDecimal quantity) {}
