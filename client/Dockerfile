# node:24-bookworm-slim gives us Node 24 on Debian, where multimon-ng is packaged
FROM node:24-bookworm-slim

# Debian's packaged librtlsdr is the old upstream driver and doesn't know about
# RTL-SDR Blog dongles (V4 - R828D tuner, V4L - R828S): it can still open the
# device and stream samples, but without the Blog-specific tuner setup it
# silently produces signal too degraded to demodulate, with no errors anywhere.
# Build osmocom/rtl-sdr from source instead. Blog V4 support arrived in v2.0.2
# and V4L ("V4 Lite") support in v2.0.3. Pinned to the exact commit of the
# v2.0.3 tag rather than tracking master, so an upstream change can't silently
# break a dongle. See https://www.rtl-sdr.com/V4/
ARG RTL_SDR_REF=797f8143266d983c56d8f35d2d442527529dd8a5
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates build-essential cmake git libusb-1.0-0-dev pkg-config \
    multimon-ng \
    && git clone https://github.com/osmocom/rtl-sdr /tmp/rtl-sdr \
    && cd /tmp/rtl-sdr && git checkout "$RTL_SDR_REF" && mkdir build && cd build \
    && cmake ../ -DINSTALL_UDEV_RULES=ON \
    && make -j"$(nproc)" && make install && ldconfig \
    && cd / && rm -rf /tmp/rtl-sdr \
    && apt-get purge -y --auto-remove build-essential cmake git pkg-config \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

VOLUME ["/data"]

ENTRYPOINT ["/docker-entrypoint.sh"]
