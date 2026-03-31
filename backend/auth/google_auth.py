import requests as http_requests


def verify_google_token(access_token: str) -> dict:
    """
    Use the Google access_token to fetch user info from Google's userinfo endpoint.
    This works with the implicit OAuth2 flow used by @react-oauth/google.
    """
    response = http_requests.get(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        headers={"Authorization": f"Bearer {access_token}"}
    )

    if response.status_code != 200:
        raise Exception(f"Failed to verify Google token: {response.text}")

    info = response.json()

    return {
        "email": info["email"],
        "name": info.get("name", ""),
        "picture": info.get("picture", "")
    }