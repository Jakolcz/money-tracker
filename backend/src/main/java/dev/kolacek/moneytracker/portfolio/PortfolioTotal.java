package dev.kolacek.moneytracker.portfolio;

import java.math.BigDecimal;
import java.util.Map;

/** The types add up to the total. Without any line, there are no types and the total is 0. */
public record PortfolioTotal(BigDecimal czk, Map<PortfolioType, BigDecimal> types) {}
