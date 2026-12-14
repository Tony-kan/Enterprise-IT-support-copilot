"""Object stores for tests: in memory, and one that is always down."""

from app.core.storage import StorageUnavailableError, StoredObject, StoredObjectNotFoundError


class MemoryObjectStore:
    def __init__(self) -> None:
        self.objects: dict[str, StoredObject] = {}

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        self.objects[key] = StoredObject(data=data, content_type=content_type)

    async def get(self, key: str) -> StoredObject:
        if key not in self.objects:
            raise StoredObjectNotFoundError()
        return self.objects[key]

    async def delete(self, key: str) -> None:
        self.objects.pop(key, None)


class BrokenObjectStore:
    async def put(self, key: str, data: bytes, content_type: str) -> None:
        raise StorageUnavailableError()

    async def get(self, key: str) -> StoredObject:
        raise StorageUnavailableError()

    async def delete(self, key: str) -> None:
        raise StorageUnavailableError()
