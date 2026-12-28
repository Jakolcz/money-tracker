package dev.kolacek.moneytracker;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.IntFunction;
import java.util.stream.IntStream;

public final class Parallel {

    public static final int COUNT = 8;

    private Parallel() {}

    /** Runs the action {@link #COUNT} times at once with the numbers from 0, and returns the results sorted. */
    public static List<Integer> run(IntFunction<Integer> action) {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Callable<Integer>> actions = IntStream.range(0, COUNT)
                    .mapToObj(i -> (Callable<Integer>) () -> action.apply(i))
                    .toList();
            return executor.invokeAll(actions).stream()
                    .map(Future::resultNow)
                    .sorted()
                    .toList();
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }
}
