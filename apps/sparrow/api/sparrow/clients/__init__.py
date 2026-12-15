"""Thin async clients for every service sparrow talks to, each with a fake.

A client does one thing: turn a method call into an HTTP request and the
response into a typed record. No retries beyond httpx defaults, no caching,
no policy; that lives in the tools. Every client has a `Fake*` sibling with
the same methods over in-memory data, so tools and evals run without a stack.
`Services` is the bag of clients the app hands every tool, real or fake;
`probe` reads the media files themselves, with ffprobe on the read-only mount.
`speedtest` measures the internet connection from the container's own host.
`raven` is the suite's own library and player, and its sign-in: it says who
a token is, and tools read it as the person asking (`ToolContext.raven`).
`arrs` is every Radarr, Sonarr and Lidarr by service and host, the same clients
`sonarr` and `radarr` hold, for the admin's questions about each as a whole.
The fleet monitor and the speed test are optional: None where not set up.
"""

from dataclasses import dataclass, field
from typing import Any

from sparrow.clients.arr import ArrClient, ArrLibrary, LidarrClient
from sparrow.clients.arr_records import ARR_SERVICES, ArrService
from sparrow.clients.base import ClientError, HttpClient
from sparrow.clients.fleet import FakeFleetMonitor, FleetMonitor, FleetMonitorClient
from sparrow.clients.media import FakeFileProbe, FileProbe, MediaProbe
from sparrow.clients.radarr import FakeRadarrClient, Radarr, RadarrClient
from sparrow.clients.raven import FakeRavenClient, RavenClient, RavenServer
from sparrow.clients.sabnzbd import FakeSabnzbdClient, Sabnzbd, SabnzbdClient
from sparrow.clients.seerr import FakeSeerrClient, Seerr, SeerrClient
from sparrow.clients.sonarr import FakeSonarrClient, Sonarr, SonarrClient
from sparrow.clients.speedtest import FakeSpeedTest, OoklaSpeedTest, SpeedTester
from sparrow.registry import Instance

ARR_CLIENTS: dict[ArrService, type[ArrClient]] = {
    "radarr": RadarrClient,
    "sonarr": SonarrClient,
    "lidarr": LidarrClient,
}


def arr_clients(instances: list[Instance], **kwargs: Any) -> dict[ArrService, dict[str, ArrClient]]:
    """One client for every Radarr, Sonarr and Lidarr configured, by service and host."""
    return {
        service: {
            i.host: ARR_CLIENTS[service](i.host, i.url, i.api_key, **kwargs)
            for i in instances
            if i.service == service
        }
        for service in ARR_SERVICES
    }


@dataclass
class Services:
    """One client per single-instance service, one per host for the rest."""

    seerr: Seerr
    raven: RavenServer
    sonarr: dict[str, Sonarr]
    radarr: dict[str, Radarr]
    sabnzbd: dict[str, Sabnzbd]
    probe: MediaProbe
    fleet: FleetMonitor | None  # CPU and memory per NAS; None when not set up
    speedtest: SpeedTester | None  # None when SPEEDTEST_HOST isn't set
    # Every Radarr, Sonarr and Lidarr, by service, then host: `sonarr` and `radarr` among them.
    arrs: dict[ArrService, dict[str, ArrLibrary]] = field(default_factory=dict)


__all__ = [
    "ClientError",
    "FakeFileProbe",
    "FakeFleetMonitor",
    "FakeRadarrClient",
    "FakeRavenClient",
    "FakeSabnzbdClient",
    "FakeSeerrClient",
    "FakeSonarrClient",
    "FakeSpeedTest",
    "FileProbe",
    "FleetMonitorClient",
    "HttpClient",
    "OoklaSpeedTest",
    "RadarrClient",
    "RavenClient",
    "SabnzbdClient",
    "SeerrClient",
    "Services",
    "SonarrClient",
]
