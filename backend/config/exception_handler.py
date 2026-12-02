from rest_framework.views import exception_handler


def custom_exception_handler(exc, context):

    response = exception_handler(exc, context)

    if response is not None:
        errors = response.data
        message = "An error occurred"

        if isinstance(errors, list):
            message = " ".join(str(m) for m in errors) or message
        elif isinstance(errors, dict):
            if "detail" in errors:
                message = str(errors["detail"])
            else:
                parts = []
                for field, msgs in errors.items():
                    if not isinstance(msgs, (list, tuple)):
                        msgs = [msgs]
                    parts.extend(str(m) for m in msgs)
                if parts:
                    message = " ".join(parts)

        response.data = {
            "success": False,
            "message": message,
            "errors": errors
        }

    return response