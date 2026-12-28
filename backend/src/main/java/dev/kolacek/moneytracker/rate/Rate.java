package dev.kolacek.moneytracker.rate;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** The latest known price of one unit in CZK, shared by all users. */
@Entity
@Getter
@Setter
public class Rate {

    @Id
    @Enumerated(EnumType.STRING)
    private Currency currency;

    private BigDecimal czk;
    private Instant validAt;
}
