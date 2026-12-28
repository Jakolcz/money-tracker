package dev.kolacek.moneytracker.rate;

import io.vertx.core.Handler;
import io.vertx.core.buffer.Buffer;
import io.vertx.core.http.HttpServerResponse;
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
        return call -> begin(call).write("{");
    }

    /** A little at a time, for ever. */
    static Handler<RoutingContext> drip() {
        return call -> {
            HttpServerResponse response = begin(call);
            call.vertx().setPeriodic(100, timer -> {
                if (response.closed()) {
                    call.vertx().cancelTimer(timer);
                } else {
                    response.write(" ");
                }
            });
        };
    }

    /** As fast as possible, for ever. */
    static Handler<RoutingContext> flood() {
        return call -> flood(begin(call));
    }

    private static void flood(HttpServerResponse response) {
        while (!response.closed() && !response.writeQueueFull()) {
            response.write(Buffer.buffer(" ".repeat(10_000)));
        }
        response.drainHandler(ready -> flood(response));
    }

    private static HttpServerResponse begin(RoutingContext call) {
        return call.response().putHeader("Content-Type", "application/json").setChunked(true);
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
