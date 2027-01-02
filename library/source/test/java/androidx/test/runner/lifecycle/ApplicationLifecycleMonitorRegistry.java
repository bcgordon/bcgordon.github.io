package androidx.test.runner.lifecycle;

public final class ApplicationLifecycleMonitorRegistry {
    private static ApplicationLifecycleMonitor it;
    public static void registerInstance(ApplicationLifecycleMonitor instance) { it = instance; }
    public static ApplicationLifecycleMonitor getInstance() { return it; }
    public static boolean isLoaded() { return it != null; }
}
