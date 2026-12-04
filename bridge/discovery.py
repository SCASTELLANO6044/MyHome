import asyncio
import ipaddress
from zeroconf import ServiceStateChange
from zeroconf.asyncio import AsyncServiceBrowser, AsyncZeroconf


async def discover() -> list[dict]:
    found = {}
    tasks = set()
    zc = AsyncZeroconf()

    async def resolve(service_type, name):
        info = await zc.async_get_service_info(service_type, name, timeout=1500)
        if info:
            for address in info.parsed_addresses():
                try:
                    ip = ipaddress.IPv4Address(address)
                    if ip.is_private and not ip.is_loopback and not ip.is_link_local:
                        found[address] = {"host": address, "name": name.removesuffix("._androidtvremote2._tcp.local.")}
                except ValueError:
                    pass

    def changed(zeroconf, service_type, name, state_change):
        if state_change != ServiceStateChange.Removed:
            task = asyncio.create_task(resolve(service_type, name))
            tasks.add(task)
            task.add_done_callback(tasks.discard)

    browser = AsyncServiceBrowser(zc.zeroconf, "_androidtvremote2._tcp.local.", handlers=[changed])
    try:
        await asyncio.sleep(2.5)
        if tasks:
            await asyncio.gather(*list(tasks), return_exceptions=True)
    finally:
        await browser.async_cancel()
        await zc.async_close()
    return sorted(found.values(), key=lambda item: item["name"])
