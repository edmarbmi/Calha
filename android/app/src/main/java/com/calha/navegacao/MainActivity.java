package com.calha.navegacao;

import android.Manifest;
import android.app.AlertDialog;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final int REQ_FOREGROUND = 1001;
    private static final int REQ_BACKGROUND = 1002;
    private static final int REQ_NOTIFICATIONS = 1003;
    private static final String CHANNEL_ID = "calha_alertas";
    private int nextNotificationId = 2000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        createNotificationChannel();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().getSettings().setGeolocationEnabled(true);
            this.bridge.getWebView().getSettings().setDomStorageEnabled(true);
            this.bridge.getWebView().addJavascriptInterface(new CalhaBridge(), "CalhaNative");
        }

        requestForegroundPermissions();
    }

    @Override
    public void onResume() {
        super.onResume();
        notifyWebPermissionsUpdated();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Alertas de tempestade e navegação",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Avisos meteorológicos e alertas do Calha.");
            channel.enableVibration(true);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasNotificationPermission() {
        boolean channelEnabled = NotificationManagerCompat.from(this).areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean runtimeGranted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;
            return runtimeGranted && channelEnabled;
        }
        return channelEnabled;
    }

    private void requestForegroundPermissions() {
        List<String> needed = new ArrayList<>();

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }

        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(
                this,
                needed.toArray(new String[0]),
                REQ_FOREGROUND
            );
        } else {
            maybeRequestBackgroundLocation();
        }
    }

    private void maybeRequestBackgroundLocation() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
        if (!hasLocationPermission()) return;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                == PackageManager.PERMISSION_GRANTED) {
            return;
        }

        new AlertDialog.Builder(this)
            .setTitle("GPS com tela desligada")
            .setMessage("Para gravar rotas e acompanhar sua posição com a tela desligada, selecione \"Permitir o tempo todo\" na próxima tela.")
            .setPositiveButton("Configurar", (dialog, which) ->
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION},
                    REQ_BACKGROUND
                )
            )
            .setNegativeButton("Agora não", null)
            .show();
    }

    private void openAppSettingsDialog(String title, String message, boolean notificationSettings) {
        new AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage(message)
            .setPositiveButton("Abrir Configurações", (dialog, which) -> {
                if (notificationSettings) {
                    openNotificationSettings();
                } else {
                    openAppDetailsSettings();
                }
            })
            .setNegativeButton("Cancelar", null)
            .show();
    }

    private void openAppDetailsSettings() {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.fromParts("package", getPackageName(), null));
        startActivity(intent);
    }

    private void openNotificationSettings() {
        Intent intent = new Intent();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        } else {
            intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getPackageName(), null));
        }
        startActivity(intent);
    }

    private void notifyWebPermissionsUpdated() {
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().post(() ->
                this.bridge.getWebView().evaluateJavascript(
                    "window.dispatchEvent(new Event('calha-permission-granted'));",
                    null
                )
            );
        }
    }

    private class CalhaBridge {
        @JavascriptInterface
        public String getLocationPermission() {
            return hasLocationPermission() ? "granted" : "denied";
        }

        @JavascriptInterface
        public String getNotificationPermission() {
            return hasNotificationPermission() ? "granted" : "denied";
        }

        @JavascriptInterface
        public void requestPermissions() {
            runOnUiThread(() -> {
                boolean needsLoc = !hasLocationPermission();
                boolean needsNotif = !hasNotificationPermission();
                if (needsLoc) {
                    requestForegroundPermissions();
                } else if (needsNotif && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_NOTIFICATIONS
                    );
                } else if (needsNotif) {
                    openNotificationSettings();
                }
            });
        }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> openAppDetailsSettings());
        }

        @JavascriptInterface
        public void openAppNotificationSettings() {
            runOnUiThread(() -> openNotificationSettings());
        }

        @JavascriptInterface
        public boolean showNotification(String title, String body) {
            if (!hasNotificationPermission()) {
                return false;
            }
            createNotificationChannel();
            Intent intent = new Intent(MainActivity.this, MainActivity.class);
            intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pendingIntent = PendingIntent.getActivity(
                MainActivity.this,
                0,
                intent,
                pendingFlags
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, CHANNEL_ID)
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(pendingIntent)
                .setAutoCancel(true);

            try {
                NotificationManagerCompat.from(MainActivity.this).notify(nextNotificationId++, builder.build());
                return true;
            } catch (SecurityException e) {
                return false;
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQ_FOREGROUND) {
            if (hasLocationPermission()) {
                maybeRequestBackgroundLocation();
            } else {
                boolean canAskAgain = ActivityCompat.shouldShowRequestPermissionRationale(
                    this,
                    Manifest.permission.ACCESS_FINE_LOCATION
                );
                if (!canAskAgain) {
                    openAppSettingsDialog(
                        "Habilitar Localização",
                        "O acesso ao GPS está bloqueado no Android. Abra as Configurações do app em Permissões → Localização e escolha \"Permitir\".",
                        false
                    );
                }
            }
            notifyWebPermissionsUpdated();
        } else if (requestCode == REQ_NOTIFICATIONS) {
            if (!hasNotificationPermission()) {
                openAppSettingsDialog(
                    "Habilitar Notificações",
                    "As notificações estão desativadas no Android. Abra as Configurações de notificação do Calha para receber alertas.",
                    true
                );
            }
            notifyWebPermissionsUpdated();
        }
    }
}
