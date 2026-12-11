# The pinned Chromium checkout lives in src/. Read the SDK's dependency list
# from the workspace root. Git handles the initial sparse checkout.
solutions = [
    {
        "name": "src",
        "url": "https://chromium.googlesource.com/chromium/src.git@feb46ee808abee961e9321277b70b55697d3f8ad",
        "managed": False,
        "deps_file": "../DEPS.base",
    },
]
