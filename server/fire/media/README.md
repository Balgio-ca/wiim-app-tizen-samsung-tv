This folder belongs to the old four-container setup. Since version 1.61, the server image downloads the fireplace video by itself into its volume: see section 12 of [docs/docker.md](../../../docs/docker.md).

With the old setup, the video for the fire mode goes here, named **fire.mp4**. `setup.sh` offers to download it from the project's releases (4K HEVC, 5 minutes, 323 MB, with its crackle sound).
To use your own instead: an MP4 in H.264 or H.265, 1080p or 4K, a loop of a few minutes, with its sound track.

Credits: fireplace video from Pexels (video 11751758), crackle sound from Pexels (video 946600), under the Pexels License.
