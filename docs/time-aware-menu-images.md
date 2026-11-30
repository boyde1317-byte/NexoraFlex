# Time-aware menu images

Menu images are selected automatically using the bot server's local time:

- **Morning:** 05:00–11:59
- **Afternoon:** 12:00–17:59
- **Evening:** 18:00–04:59

When a period image is missing, the selector uses the evening image first, then the existing menu image, and finally the global branded default. This keeps the existing image as the fallback and makes it the evening/default image until an evening image is supplied.

## Local files

Put images in the active style directory, for example:

```text
media/images/menu/menu19/morning.jpg
media/images/menu/menu19/afternoon.jpg
media/images/menu/menu19/evening.jpg
```

The same convention works for every menu style. `morning-v2.png` and `afternoon_dark.webp` are also accepted. The first matching file in alphabetical order is used for each period.

## URLs and owner command

Owners can set a URL or an existing local path for the active menu style:

```text
.setmenuimage morning https://example.com/morning.jpg
.setmenuimage afternoon ./media/images/menu/menu19/afternoon.jpg
.setmenuimage evening https://example.com/evening.jpg
```

A replied image can also be assigned to a period:

```text
.setmenuimage morning   # reply to an image
.setmenuimage afternoon # reply to an image
.setmenuimage evening   # reply to an image
```

Without a period, `.setmenuimage` keeps the existing behavior and saves a normal rotating/random menu image.
