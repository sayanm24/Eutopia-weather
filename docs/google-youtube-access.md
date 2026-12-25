# Google application: read-only YouTube access

For the "Connect Google" button on the Music tab. The button stays switched off until step 6 is done.
Everything here describes what the website does today. If the code changes, change this text before applying.

## Set up (Google Cloud console, the same project as the YouTube key)
1. APIs & Services → Library: check that **YouTube Data API v3** is enabled.
2. Google Auth Platform → Branding: app name, support email, logo, home page, privacy policy link (`/privacy`), terms link (`/terms`), authorised domain. Verify the domain in Search Console first. Google may not accept a `vercel.app` address as your own domain; you may need a domain you bought.
3. Data access → Add scope: `https://www.googleapis.com/auth/youtube.readonly`. Add no other scope.
4. Clients → Create OAuth client → **Web application**. Authorised JavaScript origins: your live address and your preview address. No redirect address is needed.
5. Audience: while testing, add your own Google account under **Test users**. Up to 100 test users can use it before approval.
6. Set `GOOGLE_YOUTUBE_CLIENT_ID` to the client ID in Vercel (Preview first, then Production after approval) and redeploy. The client ID is public; there is no secret to store.
7. Audience → Publish app, then Verification centre → Submit, with the texts below.

## Why this scope (paste into "How will the scopes be used?")
> Our website plays music that suits the weather. Listeners can choose to play the playlists they already have on YouTube. When a listener taps "Connect Google", we use youtube.readonly to (1) list their own playlists and liked videos, (2) list the videos in a playlist they open, and (3) check which of those videos may be embedded. The songs then play in YouTube's own embedded player, which stays visible. We never create, change, upload or delete anything.
>
> A narrower scope isn't possible: reading a user's private playlists and liked videos needs youtube.readonly, which is the smallest scope the YouTube Data API offers for it. An API key can only read public and unlisted playlists, and we use that for the "paste a link" option.

## Data handling (paste into the data questions)
> The access token is kept only in the memory of the open page. It is never written to storage, never sent to our server and never logged. Requests go straight from the listener's browser to Google. Playlist names and songs are shown on screen and forgotten when the page closes. Liking or playing a song in our app saves that song in the listener's own account, as with any other song. Google user data is not sold, not used for advertising and not sent to any AI model. "Disconnect and forget" revokes the permission at Google and clears everything read with it.

## Privacy policy text (already on `/privacy`)
The policy must name YouTube API Services, link the YouTube Terms of Service and Google Privacy Policy, link the Google permissions page, and say that use of Google data follows the Google API Services User Data Policy, including the Limited Use requirements.

## Demo video (2 to 3 minutes, unlisted on YouTube, in English)
1. Show the address bar with the live site, then the home page. Say what the site does.
2. Open Music → "Use the playlists in my Google account". Read the explanation on screen aloud.
3. Tap Connect Google. Keep the whole consent window visible: the app name, the client ID in its address bar, and the read-only permission.
4. Show your playlists appear. Open one, play a song, and show YouTube's visible player.
5. Tap "Disconnect and forget". Open myaccount.google.com/permissions and show that the app is gone.
6. Open the privacy policy and show the YouTube section.

## Good to know
- Google calls youtube.readonly a *sensitive* scope. Review usually takes days to weeks and they may email questions.
- YouTube Music's automatic mixes are often missing from the API. The site says so.
- Listing playlists uses the project's daily YouTube quota: about 1 unit for each 50 playlists or songs.
