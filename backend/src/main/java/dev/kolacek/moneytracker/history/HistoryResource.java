package dev.kolacek.moneytracker.history;

import dev.kolacek.moneytracker.portfolio.PortfolioService;
import dev.kolacek.moneytracker.portfolio.PortfolioTotal;
import io.quarkus.security.Authenticated;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.function.Consumer;
import org.eclipse.microprofile.jwt.JsonWebToken;

/** Every change takes the lock of the portfolio first, see {@link PortfolioService#lock}. */
@Path("/api")
@Produces(MediaType.APPLICATION_JSON)
@Authenticated
@RunOnVirtualThread
@Transactional
class HistoryResource {

    @Inject
    JsonWebToken jwt;

    @Inject
    HistoryRepository history;

    @Inject
    PortfolioService portfolio;

    @Inject
    Clock clock;

    @GET
    @Path("/history")
    public HistoryResponse get() {
        return HistoryResponse.of(history.snapshots(jwt.getSubject()), history.goal(jwt.getSubject()), today());
    }

    @PUT
    @Path("/snapshots/today")
    public HistoryResponse saveToday() {
        portfolio.lock(jwt.getSubject());
        PortfolioTotal total = portfolio
                .total(jwt.getSubject())
                .filter(found -> !found.types().isEmpty())
                .orElseThrow(() -> new ClientErrorException(Response.Status.CONFLICT));
        save(today(), snapshot -> snapshot.set(total.czk(), total.types()));
        return get();
    }

    @PUT
    @Path("/snapshots/{date}")
    public HistoryResponse saveSnapshot(String date, @NotNull @Valid SnapshotRequest request) {
        LocalDate day = day(date);
        require(!day.isAfter(today()));
        portfolio.lock(jwt.getSubject());
        save(day, snapshot -> snapshot.correct(request.total()));
        return get();
    }

    /** Also a future day: the import does not come through here, and a wrong date must not stay forever. */
    @DELETE
    @Path("/snapshots/{date}")
    public HistoryResponse deleteSnapshot(String date) {
        LocalDate day = day(date);
        portfolio.lock(jwt.getSubject());
        if (!history.deleteSnapshot(jwt.getSubject(), day)) {
            throw new NotFoundException();
        }
        return get();
    }

    @PUT
    @Path("/goal")
    public HistoryResponse saveGoal(@NotNull @Valid GoalRequest request) {
        // Later years are not yyyy-MM-dd, and at some point too much for Postgres.
        require(!request.targetDate().isBefore(today()) && request.targetDate().getYear() <= 9999);
        portfolio.lock(jwt.getSubject());
        Goal goal = new Goal();
        goal.setOwnerId(jwt.getSubject());
        goal.setAmount(request.amount());
        goal.setTargetDate(request.targetDate());
        history.getEntityManager().merge(goal);
        return get();
    }

    @DELETE
    @Path("/goal")
    public HistoryResponse deleteGoal() {
        portfolio.lock(jwt.getSubject());
        Goal goal = history.goal(jwt.getSubject());
        if (goal != null) {
            history.getEntityManager().remove(goal);
        }
        return get();
    }

    /** Adds the snapshot of the day, or changes it when there is one. */
    private void save(LocalDate day, Consumer<Snapshot> change) {
        Snapshot snapshot = history.snapshot(jwt.getSubject(), day).orElseGet(() -> {
            Snapshot added = new Snapshot();
            added.setOwnerId(jwt.getSubject());
            added.setDate(day);
            return added;
        });
        change.accept(snapshot);
        history.persist(snapshot);
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(ZoneId.of("Europe/Prague")));
    }

    private static LocalDate day(String date) {
        try {
            LocalDate day = LocalDate.parse(date);
            // Postgres has no year 0, and no dates at all long before it or long after the year 9999.
            require(day.getYear() > 0 && day.getYear() <= 9999);
            return day;
        } catch (DateTimeParseException e) {
            throw new BadRequestException(e);
        }
    }

    private static void require(boolean valid) {
        if (!valid) {
            throw new BadRequestException();
        }
    }
}
