package dev.kolacek.moneytracker.budget;

import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Both inserts are {@code on conflict do nothing}: of two requests at the same time, the second one waits for the first
 * and then finds the row, instead of failing on the unique constraint.
 *
 * <p>Whoever changes a budget or its lines locks the budget first. The lines are loaded by a later query, so they
 * contain what the previous change saved.
 */
@ApplicationScoped
class BudgetRepository implements PanacheRepositoryBase<Budget, UUID> {

    List<Budget> months(String ownerId) {
        return list("ownerId = ?1 and month is not null order by month desc", ownerId);
    }

    Optional<Budget> month(String ownerId, LocalDate month, LockModeType lock) {
        return find("ownerId = ?1 and month = ?2", ownerId, month).withLock(lock).firstResultOptional();
    }

    /** Created empty on first use. */
    Budget template(String ownerId, LockModeType lock) {
        getEntityManager()
                .createNativeStatement("insert into budget (owner_id) values (?1) on conflict do nothing")
                .setParameter(1, ownerId)
                .execute();
        return find("ownerId = ?1 and month is null", ownerId).withLock(lock).singleResult();
    }

    /** False when the month already exists. */
    boolean createMonth(String ownerId, LocalDate month, short weeks) {
        return getEntityManager()
                        .createNativeStatement("insert into budget (owner_id, month, weeks, weeks_left)"
                                + " values (?1, ?2, ?3, ?3) on conflict do nothing")
                        .setParameter(1, ownerId)
                        .setParameter(2, month)
                        .setParameter(3, weeks)
                        .execute()
                == 1;
    }

    /** The line may be gone by the time its budget is locked. */
    Optional<BudgetItem> itemForChange(String ownerId, UUID id) {
        return find("ownerId = ?1 and id = (select i.budget.id from BudgetItem i where i.id = ?2)", ownerId, id)
                .withLock(LockModeType.PESSIMISTIC_WRITE)
                .firstResultOptional()
                .flatMap(budget -> budget.getItems().stream()
                        .filter(item -> item.getId().equals(id))
                        .findFirst());
    }
}
