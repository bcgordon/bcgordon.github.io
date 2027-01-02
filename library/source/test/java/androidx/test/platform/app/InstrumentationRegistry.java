package androidx.test.platform.app;

import android.app.Instrumentation;

public final class InstrumentationRegistry {
    private static Instrumentation it;
    public static Instrumentation getInstrumentation() { return it; }
    public static void registerInstance(Instrumentation instance, android.os.Bundle arguments) { it = instance; }
}
