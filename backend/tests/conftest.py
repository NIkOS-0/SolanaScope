"""Test environment: never touch the network or the live data provider."""

import os

# The app loads .env, which may point at live data; tests must stay offline.
os.environ["DATA_PROVIDER"] = "fixture"
