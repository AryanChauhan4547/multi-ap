# DashDish

Run the storefront and tracking service with Python 3. No package installation is required.

```sh
cd "/Users/aryanchauhan/multi ap/food-delivery"
python3 server.py --port 4173
```

Open [DashDish on this Mac](http://localhost:4173). The India-focused catalog contains illustrative dishes and rupee prices. Each menu links to the brand’s own site. A DashDish order records a delivery you arrange separately. The app does not submit an order or payment to a restaurant.

## Find nearby restaurants

Search for an address such as Sector 35, Chandigarh, or choose **Use my current location**. The list ranks mapped venues by straight-line distance within 5 km. Select a venue to see its map pin. **Adjust delivery pin** lets you move a sector-level match to the entrance before checkout. Chandigarh discovery uses a bundled [OpenStreetMap](https://www.openstreetmap.org/copyright) snapshot under ODbL. Other areas use Photon address search and Overpass venue lookup. Listings do not establish ordering availability.

## Track a delivery

1. Add dishes to the bag, enter the delivery address and select **Create local order**.
2. Open **Track order** in the customer’s browser. Under **My orders**, select **Share driver link** and give that private link to the courier.
3. The courier opens the driver link, selects **Share my location**, allows browser location access and keeps the page open. The customer sees each reported position and its timestamp. After the courier selects **Confirm pickup**, the tracking page opens a street map automatically. The rider marker follows reported GPS updates. Pan or zoom to explore, then select **Recenter** to follow the courier again.
4. The courier updates the order status as it progresses. Marking the order delivered clears its stored coordinates.

## Use two physical devices

Both devices must be able to reach the same server. For phone GPS, use a reachable HTTPS hostname with a certificate the phone trusts. With an existing certificate and key for that hostname, run:

```sh
python3 server.py --host 0.0.0.0 --port 4173 --cert /path/to/fullchain.pem --key /path/to/privkey.pem
```

Open the storefront through that hostname **before** copying links. A localhost link always opens on the receiving device itself. An HTTPS reverse proxy forwarding to the local service also works.

The SQLite order database lives under `.local/` by default. Use `--db /path/to/orders.sqlite3` to select a persistent volume. Customer links allow viewing one order. Driver links allow updating it. Treat both links as private.
