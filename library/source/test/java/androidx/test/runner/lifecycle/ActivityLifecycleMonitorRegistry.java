package androidx.test.runner.lifecycle;

public final class ActivityLifecycleMonitorRegistry {
    private static ActivityLifecycleMonitor it;
    public static void registerInstance(ActivityLifecycleMonitor instance) { it = instance; }
    public static ActivityLifecycleMonitor getInstance() { return it; }
    public static boolean isLoaded() { return it != null; }
}
