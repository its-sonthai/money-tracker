/**
 * Expo Config Plugin — registers MoneyTrackerNotificationListener and TransactionActionReceiver
 * in AndroidManifest.xml during `npx expo prebuild`.
 *
 * Notice: Deliberately requests ZERO SMS permissions (READ_SMS / RECEIVE_SMS) and does NOT
 * request restricted REQUEST_IGNORE_BATTERY_OPTIMIZATIONS.
 */
export function withMoneyTrackerAndroidListener(config) {
  return {
    ...config,
    android: {
      ...config.android,
      permissions: [
        ...(config.android?.permissions ?? []),
        'android.permission.POST_NOTIFICATIONS',
      ],
    },
    extra: {
      ...config.extra,
      moneyTrackerNativeServices: {
        notificationListenerService: {
          name: 'com.moneytracker.notifications.MoneyTrackerNotificationListener',
          permission: 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          intentAction: 'android.service.notification.NotificationListenerService',
        },
        actionReceiver: {
          name: 'com.moneytracker.notifications.TransactionActionReceiver',
          exported: false,
          actions: [
            'com.moneytracker.ACTION_QUICK_CATEGORIZE',
            'com.moneytracker.ACTION_ADD_NOTE',
          ],
        },
      },
    },
  };
}
