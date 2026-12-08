#ddev-silent-no-warn: our own file, so no need for DDEV's custom config warning
# proxy the Vite dev server at /vite-dev/ — see apache-vite.conf
RUN a2enmod proxy proxy_http proxy_wstunnel
COPY apache-vite.conf /etc/apache2/conf-enabled/vite.conf

# ICU's bundled tz data (PHP intl, so Symfony's & Twig's intl date formatting) predates Alberta's
# permanent UTC−6 from 2026-11-01. Override it with Unicode's build of current tzdata — bump
# the version with each tzdata release that matters (github.com/unicode-org/icu-data, tzdata/icunew)
ARG ICU_TZDATA_VERSION=2026f
RUN mkdir -p /usr/share/icu-tzdata \
    && for f in zoneinfo64 metaZones timezoneTypes windowsZones; do \
        curl -fsSL -o /usr/share/icu-tzdata/$f.res \
            https://raw.githubusercontent.com/unicode-org/icu-data/main/tzdata/icunew/${ICU_TZDATA_VERSION}/44/le/$f.res; \
    done
ENV ICU_TIMEZONE_FILES_DIR=/usr/share/icu-tzdata
