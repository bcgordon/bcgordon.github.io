package androidx.test.runner.intent;

public final class IntentStubberRegistry {
    private static IntentStubber it;
    public static void registerInstance(IntentStubber instance) { it = instance; }
    public static IntentStubber getInstance() { return it; }
    public static boolean isLoaded() { return it != null; }
}
