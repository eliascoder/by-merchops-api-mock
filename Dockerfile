FROM wiremock/wiremock:latest

EXPOSE 8080

COPY --chown=wiremock:wiremock wiremock/ /home/wiremock/

CMD ["--port", "8080", "--root-dir", "/home/wiremock", "--global-response-templating", "--verbose", "--disable-gzip"]
