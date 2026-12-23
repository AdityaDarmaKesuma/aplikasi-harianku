package site.adityadarma.harianku;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.ServerPath;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PerangkatPlugin.class);
        registerPlugin(PembaruanPlugin.class);
        String folder = PembaruanPlugin.folderToOpen(this);
        if (folder != null) bridgeBuilder.setServerPath(new ServerPath(ServerPath.PathType.BASE_PATH, folder));
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
