package androidx.test.internal.runner.lifecycle;

import android.app.Activity;
import androidx.test.runner.lifecycle.*;
import java.util.*;

public final class ActivityLifecycleMonitorImpl implements ActivityLifecycleMonitor {
    private final Map<Activity, Stage> stages = new LinkedHashMap<>();
    public void signalLifecycleChange(Stage stage, Activity activity) { stages.put(activity, stage); }
    public void addLifecycleCallback(ActivityLifecycleCallback callback) { }
    public void removeLifecycleCallback(ActivityLifecycleCallback callback) { }
    public Stage getLifecycleStageOf(Activity activity) { return stages.get(activity); }
    public Collection<Activity> getActivitiesInStage(Stage stage) {
        List<Activity> in = new ArrayList<>();
        for (Map.Entry<Activity, Stage> e : stages.entrySet()) if (e.getValue() == stage) in.add(e.getKey());
        return in;
    }
}
