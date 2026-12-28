package dev.kolacek.moneytracker.budget;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UuidGenerator;

@Entity
@Getter
@Setter
class Budget {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    private String ownerId;

    /** The first day of the month, or null for the template. */
    private LocalDate month;

    private short weeks;
    private short weeksLeft;
    private BigDecimal balance;

    @OneToMany(mappedBy = "budget", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position, id")
    private List<BudgetItem> items = new ArrayList<>();

    boolean isTemplate() {
        return month == null;
    }

    void addItem(BudgetItemRequest request) {
        BudgetItem item = new BudgetItem();
        item.setBudget(this);
        item.setPosition(items.isEmpty() ? 0 : items.getLast().getPosition() + 1);
        item.apply(request);
        items.add(item);
    }
}
