package dev.kolacek.moneytracker.budget;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Getter
@Setter
class BudgetItem {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    private Budget budget;

    private int position;
    private String name;
    private BigDecimal amount;
    private boolean weekly;
    private boolean paid;
    private String note;

    void apply(BudgetItemRequest request) {
        name = request.name();
        amount = request.amount();
        weekly = request.weekly();
        paid = request.paid();
        note = request.note() == null || request.note().matches(BudgetItemRequest.BLANK) ? null : request.note();
    }
}
