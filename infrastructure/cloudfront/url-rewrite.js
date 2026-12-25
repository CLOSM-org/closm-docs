/**
 * CloudFront Function: URL Rewrite for Static Sites
 *
 * CloudFront + OAC doesn't support the S3 index document feature, so
 * directory-style routes are mapped to index.html here. URLs without the
 * trailing slash are redirected, so that each page has one canonical URL.
 *
 *   /about/      -> /about/index.html (rewrite)
 *   /about?a=1   -> 301 /about/?a=1
 *   /style.css   -> unchanged
 *   /            -> unchanged (handled by DefaultRootObject)
 *
 * Function Name: closm-docs-url-rewrite
 * Runtime: cloudfront-js-2.0
 * Test: pnpm test
 */
function handler(event) {
    var request = event.request;
    var uri = request.uri;

    if (uri === '/') {
        return request;
    }

    if (uri.endsWith('/')) {
        request.uri = uri + 'index.html';
        return request;
    }

    // An extension starts with a letter, so /v1.0 is a page and /style.css is a file
    if (/\.[a-z][a-z0-9_]*$/i.test(uri)) {
        return request;
    }

    // The host is spelled out because "Location: //example.com/" would leave this site
    return {
        statusCode: 301,
        statusDescription: 'Moved Permanently',
        headers: {
            location: {
                value: 'https://' + request.headers.host.value + uri + '/' + toQueryString(request.querystring)
            }
        }
    };
}

function toQueryString(querystring) {
    var pairs = [];
    Object.keys(querystring).forEach(function (key) {
        var param = querystring[key];
        (param.multiValue || [param]).forEach(function (item) {
            pairs.push(key + '=' + item.value);
        });
    });
    return pairs.length ? '?' + pairs.join('&') : '';
}
