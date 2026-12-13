"""Browsing and searching a music service's own library, using the keys the WiiM already
holds for that account. Pure data helpers only: no network, no secrets kept. The WiiM hands
its account keys to whatever asks on the LAN (GetUserInfo); this server, which the user runs
on their own machine, uses them to read the service's catalogue, then hands the WiiM an album
id to play, exactly as the WiiM's own app does. The keys never leave the user's network.

The app (the TV) never sees a key: it asks this server for a list and gets back only titles,
album ids and cover art.
"""
import json
import urllib.parse

QOBUZ_API = "https://www.qobuz.com/api.json/0.2/"


def creds_from_result(source, result):
    """The keys a service needs, from the GetUserInfo Result (already parsed from JSON).
    Returns {} when a field is missing, so the caller reports 'not signed in' rather than guessing."""
    if not isinstance(result, dict):
        return {}
    if source == "Qobuz":
        if result.get("clientId") and result.get("accessToken"):
            return {"app_id": str(result["clientId"]), "token": str(result["accessToken"])}
    elif source == "Tidal":
        user = result.get("user") or {}
        if result.get("access_token") and user.get("userId"):
            return {"token": str(result["access_token"]), "user_id": str(user["userId"]),
                    "country": str(user.get("countryCode") or "US")}
    return {}


# ---- Qobuz ----

# Qobuz search needs only the app id (public); it is not an account secret, and no user token
# is sent. The album ids it returns are handed straight to the WiiM to play.
def qobuz_search_url(creds, query, limit=50):
    q = {"query": query, "type": "albums", "limit": limit, "app_id": creds["app_id"]}
    return QOBUZ_API + "catalog/search?" + urllib.parse.urlencode(q)


def _qobuz_album(a):
    if not isinstance(a, dict) or not a.get("id"):
        return None
    artist = a.get("artist") or a.get("performer") or {}
    image = a.get("image") or {}
    return {
        "name": a.get("title") or "",
        "albumId": str(a["id"]),
        "artist": (artist.get("name") if isinstance(artist, dict) else "") or "",
        "pic": image.get("large") or image.get("small") or image.get("thumbnail") or "",
        "source": "Qobuz",
    }


def qobuz_albums(data):
    """Normalize a Qobuz favorites or search payload to a flat list of albums."""
    if not isinstance(data, dict):
        return []
    items = ((data.get("albums") or {}).get("items")) or []
    out = []
    for a in items:
        album = _qobuz_album(a)
        if album:
            out.append(album)
    return out


# ---- dispatch ----

# search: works with the app id alone. library: needs a user token the WiiM's token is not
# accepted for yet, so it is left off until that is solved.
SERVICES = {
    "Qobuz": {
        "search_url": qobuz_search_url,
        "parse": qobuz_albums,
    },
}


def parse_result_text(text):
    """The Result tag of GetUserInfo is a JSON string; return it parsed, or None."""
    try:
        return json.loads(text)
    except (ValueError, TypeError):
        return None
