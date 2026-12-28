package dev.kolacek.moneytracker.history;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

/** One per user. */
@Entity
@Getter
@Setter
class Goal {

    @Id
    private String ownerId;

    private BigDecimal amount;
    private LocalDate targetDate;
}
