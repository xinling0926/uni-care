self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title ?? "Uni-Care", {
      body: data.body ?? "",
      icon: data.icon ?? "/icons/icon-192.png",
      badge: data.badge ?? "/icons/badge-72.png",
      tag: data.tag,
      data: data.data ?? {},
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? "/";
  event.waitUntil(clients.openWindow(url));
});
