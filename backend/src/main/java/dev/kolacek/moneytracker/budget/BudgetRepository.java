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
 */
@ApplicationScoped
class BudgetRepository implements PanacheRepositoryBase<Budget, UUID> {

    List<Budget> months(String ownerId) {
        return list("ownerId = ?1 and month is not null order by month desc", ownerId);
    }

    Optional<Budget> month(String ownerId, LocalDate month) {
        return find("ownerId = ?1 and month = ?2", ownerId, month).firstResultOptional();
    }

    /** Created empty on first use. */
    Budget template(String ownerId) {
        getEntityManager()
                .createNativeQuery("insert into budget (owner_id) values (?1) on conflict do nothing")
                .setParameter(1, ownerId)
                .executeUpdate();
        return find("ownerId = ?1 and month is null", ownerId).singleResult();
    }

    /** False when the month already exists. */
    boolean createMonth(String ownerId, LocalDate month, short weeks) {
        return getEntityManager()
                        .createNativeQuery("insert into budget (owner_id, month, weeks, weeks_left)"
                                + " values (?1, ?2, ?3, ?3) on conflict do nothing")
                        .setParameter(1, ownerId)
                        .setParameter(2, month)
                        .setParameter(3, weeks)
                        .executeUpdate()
                == 1;
    }

    /** Locked, so that a change that waited for a deletion of the same line finds nothing instead of failing. */
    Optional<BudgetItem> item(String ownerId, UUID id) {
        return getEntityManager()
                .createQuery("from BudgetItem where id = ?1 and budget.ownerId = ?2", BudgetItem.class)
                .setParameter(1, id)
                .setParameter(2, ownerId)
                .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                .getResultStream()
                .findFirst();
    }
}
