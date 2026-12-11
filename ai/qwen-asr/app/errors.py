class ServiceError(Exception):
    """An error the caller is told about. `message` never carries audio or transcript."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
