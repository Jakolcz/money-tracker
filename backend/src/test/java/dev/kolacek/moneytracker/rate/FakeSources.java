package dev.kolacek.moneytracker.rate;

import io.vertx.core.Handler;
import io.vertx.ext.web.Router;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

/** Plays ČNB and Coinmate; the test profile in application.yaml points here. */
@ApplicationScoped
class FakeSources {

    private volatile Handler<RoutingContext> cnb;
    private volatile Handler<RoutingContext> coinmate;

    void routes(@Observes Router router) {
        router.get("/fake/cnbapi/exrates/daily").handler(call -> cnb.handle(call));
        router.get("/fake/api/ticker").handler(call -> {
            if ("BTC_CZK".equals(call.request().getParam("currencyPair"))) {
                coinmate.handle(call);
            } else {
                call.fail(404);
            }
        });
    }

    void cnb(Handler<RoutingContext> answer) {
        cnb = answer;
    }

    void coinmate(Handler<RoutingContext> answer) {
        coinmate = answer;
    }

    static Handler<RoutingContext> json(String body) {
        return call -> call.response().putHeader("Content-Type", "application/json").end(body);
    }

    static Handler<RoutingContext> status(int status) {
        return call -> call.response().setStatusCode(status).end();
    }

    static Handler<RoutingContext> silence() {
        return call -> {};
    }

    static Handler<RoutingContext> halfAnAnswer() {
        return call -> call.response()
                .putHeader("Content-Type", "application/json")
                .setChunked(true)
                .write("{");
    }

    static Handler<RoutingContext> brokenConnection() {
        return call -> call.request().connection().close();
    }

    /** An answer saved from the real source, with the prices rounded. */
    static String sample(String name) {
        try (InputStream file = FakeSources.class.getResourceAsStream("/rates/" + name)) {
            return new String(file.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
