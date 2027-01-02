package androidx.test.runner.intent;

public final class IntentMonitorRegistry {
    private static IntentMonitor it;
    public static void registerInstance(IntentMonitor instance) { it = instance; }
    public static IntentMonitor getInstance() { return it; }
    public static boolean isLoaded() { return it != null; }
}
