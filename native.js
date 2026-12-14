(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res) => function __init() {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // node_modules/@capacitor/core/dist/index.js
  var ExceptionCode, CapacitorException, getPlatformId, createCapacitor, initCapacitorGlobal, Capacitor, registerPlugin, WebPlugin, encode, decode, CapacitorCookiesPluginWeb, CapacitorCookies, readBlobAsBase64, normalizeHttpHeaders, buildUrlParams, buildRequestInit, CapacitorHttpPluginWeb, CapacitorHttp, SystemBarsStyle, SystemBarType, SystemBarsPluginWeb, SystemBars;
  var init_dist = __esm({
    "node_modules/@capacitor/core/dist/index.js"() {
      (function(ExceptionCode2) {
        ExceptionCode2["Unimplemented"] = "UNIMPLEMENTED";
        ExceptionCode2["Unavailable"] = "UNAVAILABLE";
      })(ExceptionCode || (ExceptionCode = {}));
      CapacitorException = class extends Error {
        constructor(message, code, data) {
          super(message);
          this.message = message;
          this.code = code;
          this.data = data;
        }
      };
      getPlatformId = (win) => {
        var _a, _b;
        if (win === null || win === void 0 ? void 0 : win.androidBridge) {
          return "android";
        } else if ((_b = (_a = win === null || win === void 0 ? void 0 : win.webkit) === null || _a === void 0 ? void 0 : _a.messageHandlers) === null || _b === void 0 ? void 0 : _b.bridge) {
          return "ios";
        } else {
          return "web";
        }
      };
      createCapacitor = (win) => {
        const capCustomPlatform = win.CapacitorCustomPlatform || null;
        const cap = win.Capacitor || {};
        const Plugins = cap.Plugins = cap.Plugins || {};
        const getPlatform = () => {
          return capCustomPlatform !== null ? capCustomPlatform.name : getPlatformId(win);
        };
        const isNativePlatform = () => getPlatform() !== "web";
        const isPluginAvailable = (pluginName) => {
          const plugin = registeredPlugins.get(pluginName);
          if (plugin === null || plugin === void 0 ? void 0 : plugin.platforms.has(getPlatform())) {
            return true;
          }
          if (getPluginHeader(pluginName)) {
            return true;
          }
          return false;
        };
        const getPluginHeader = (pluginName) => {
          var _a;
          return (_a = cap.PluginHeaders) === null || _a === void 0 ? void 0 : _a.find((h) => h.name === pluginName);
        };
        const handleError = (err) => win.console.error(err);
        const registeredPlugins = /* @__PURE__ */ new Map();
        const registerPlugin2 = (pluginName, jsImplementations = {}) => {
          const registeredPlugin = registeredPlugins.get(pluginName);
          if (registeredPlugin) {
            console.warn(`Capacitor plugin "${pluginName}" already registered. Cannot register plugins twice.`);
            return registeredPlugin.proxy;
          }
          const platform = getPlatform();
          const pluginHeader = getPluginHeader(pluginName);
          let jsImplementation;
          const loadPluginImplementation = async () => {
            if (!jsImplementation && platform in jsImplementations) {
              jsImplementation = typeof jsImplementations[platform] === "function" ? jsImplementation = await jsImplementations[platform]() : jsImplementation = jsImplementations[platform];
            } else if (capCustomPlatform !== null && !jsImplementation && "web" in jsImplementations) {
              jsImplementation = typeof jsImplementations["web"] === "function" ? jsImplementation = await jsImplementations["web"]() : jsImplementation = jsImplementations["web"];
            }
            return jsImplementation;
          };
          const createPluginMethod = (impl, prop) => {
            var _a, _b;
            if (pluginHeader) {
              const methodHeader = pluginHeader === null || pluginHeader === void 0 ? void 0 : pluginHeader.methods.find((m) => prop === m.name);
              if (methodHeader) {
                if (methodHeader.rtype === "promise") {
                  return (options) => cap.nativePromise(pluginName, prop.toString(), options);
                } else {
                  return (options, callback) => cap.nativeCallback(pluginName, prop.toString(), options, callback);
                }
              } else if (impl) {
                return (_a = impl[prop]) === null || _a === void 0 ? void 0 : _a.bind(impl);
              }
            } else if (impl) {
              return (_b = impl[prop]) === null || _b === void 0 ? void 0 : _b.bind(impl);
            } else {
              throw new CapacitorException(`"${pluginName}" plugin is not implemented on ${platform}`, ExceptionCode.Unimplemented);
            }
          };
          const createPluginMethodWrapper = (prop) => {
            let remove;
            const wrapper = (...args) => {
              const p = loadPluginImplementation().then((impl) => {
                const fn = createPluginMethod(impl, prop);
                if (fn) {
                  const p2 = fn(...args);
                  remove = p2 === null || p2 === void 0 ? void 0 : p2.remove;
                  return p2;
                } else {
                  throw new CapacitorException(`"${pluginName}.${prop}()" is not implemented on ${platform}`, ExceptionCode.Unimplemented);
                }
              });
              if (prop === "addListener") {
                p.remove = async () => remove();
              }
              return p;
            };
            wrapper.toString = () => `${prop.toString()}() { [capacitor code] }`;
            Object.defineProperty(wrapper, "name", {
              value: prop,
              writable: false,
              configurable: false
            });
            return wrapper;
          };
          const addListener = createPluginMethodWrapper("addListener");
          const removeListener = createPluginMethodWrapper("removeListener");
          const addListenerNative = (eventName, callback) => {
            const call = addListener({ eventName }, callback).then((callbackId) => callbackId);
            const remove = async () => {
              const callbackId = await call;
              await removeListener({
                eventName,
                callbackId
              });
            };
            const p = new Promise((resolve) => call.then(() => resolve({ remove })));
            p.remove = async () => {
              console.warn(`Using addListener() without 'await' is deprecated.`);
              await remove();
            };
            return p;
          };
          const proxy = new Proxy({}, {
            get(_, prop) {
              switch (prop) {
                // https://github.com/facebook/react/issues/20030
                case "$$typeof":
                  return void 0;
                case "toJSON":
                  return () => ({});
                case "addListener":
                  return pluginHeader ? addListenerNative : addListener;
                case "removeListener":
                  return removeListener;
                default:
                  return createPluginMethodWrapper(prop);
              }
            }
          });
          Plugins[pluginName] = proxy;
          registeredPlugins.set(pluginName, {
            name: pluginName,
            proxy,
            platforms: /* @__PURE__ */ new Set([...Object.keys(jsImplementations), ...pluginHeader ? [platform] : []])
          });
          return proxy;
        };
        if (!cap.convertFileSrc) {
          cap.convertFileSrc = (filePath) => filePath;
        }
        cap.getPlatform = getPlatform;
        cap.handleError = handleError;
        cap.isNativePlatform = isNativePlatform;
        cap.isPluginAvailable = isPluginAvailable;
        cap.registerPlugin = registerPlugin2;
        cap.Exception = CapacitorException;
        cap.DEBUG = !!cap.DEBUG;
        cap.isLoggingEnabled = !!cap.isLoggingEnabled;
        return cap;
      };
      initCapacitorGlobal = (win) => win.Capacitor = createCapacitor(win);
      Capacitor = /* @__PURE__ */ initCapacitorGlobal(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
      registerPlugin = Capacitor.registerPlugin;
      WebPlugin = class {
        constructor() {
          this.listeners = {};
          this.retainedEventArguments = {};
          this.windowListeners = {};
        }
        addListener(eventName, listenerFunc) {
          let firstListener = false;
          const listeners = this.listeners[eventName];
          if (!listeners) {
            this.listeners[eventName] = [];
            firstListener = true;
          }
          this.listeners[eventName].push(listenerFunc);
          const windowListener = this.windowListeners[eventName];
          if (windowListener && !windowListener.registered) {
            this.addWindowListener(windowListener);
          }
          if (firstListener) {
            this.sendRetainedArgumentsForEvent(eventName);
          }
          const remove = async () => this.removeListener(eventName, listenerFunc);
          const p = Promise.resolve({ remove });
          return p;
        }
        async removeAllListeners() {
          this.listeners = {};
          for (const listener in this.windowListeners) {
            this.removeWindowListener(this.windowListeners[listener]);
          }
          this.windowListeners = {};
        }
        notifyListeners(eventName, data, retainUntilConsumed) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            if (retainUntilConsumed) {
              let args = this.retainedEventArguments[eventName];
              if (!args) {
                args = [];
              }
              args.push(data);
              this.retainedEventArguments[eventName] = args;
            }
            return;
          }
          listeners.forEach((listener) => listener(data));
        }
        hasListeners(eventName) {
          var _a;
          return !!((_a = this.listeners[eventName]) === null || _a === void 0 ? void 0 : _a.length);
        }
        registerWindowListener(windowEventName, pluginEventName) {
          this.windowListeners[pluginEventName] = {
            registered: false,
            windowEventName,
            pluginEventName,
            handler: (event) => {
              this.notifyListeners(pluginEventName, event);
            }
          };
        }
        unimplemented(msg = "not implemented") {
          return new Capacitor.Exception(msg, ExceptionCode.Unimplemented);
        }
        unavailable(msg = "not available") {
          return new Capacitor.Exception(msg, ExceptionCode.Unavailable);
        }
        async removeListener(eventName, listenerFunc) {
          const listeners = this.listeners[eventName];
          if (!listeners) {
            return;
          }
          const index = listeners.indexOf(listenerFunc);
          if (index !== -1) {
            this.listeners[eventName].splice(index, 1);
          }
          if (!this.listeners[eventName].length) {
            this.removeWindowListener(this.windowListeners[eventName]);
          }
        }
        addWindowListener(handle) {
          window.addEventListener(handle.windowEventName, handle.handler);
          handle.registered = true;
        }
        removeWindowListener(handle) {
          if (!handle) {
            return;
          }
          window.removeEventListener(handle.windowEventName, handle.handler);
          handle.registered = false;
        }
        sendRetainedArgumentsForEvent(eventName) {
          const args = this.retainedEventArguments[eventName];
          if (!args) {
            return;
          }
          delete this.retainedEventArguments[eventName];
          args.forEach((arg) => {
            this.notifyListeners(eventName, arg);
          });
        }
      };
      encode = (str) => encodeURIComponent(str).replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent).replace(/[()]/g, escape);
      decode = (str) => str.replace(/(%[\dA-F]{2})+/gi, decodeURIComponent);
      CapacitorCookiesPluginWeb = class extends WebPlugin {
        async getCookies() {
          const cookies = document.cookie;
          const cookieMap = {};
          cookies.split(";").forEach((cookie) => {
            if (cookie.length <= 0)
              return;
            let [key, value] = cookie.replace(/=/, "CAP_COOKIE").split("CAP_COOKIE");
            key = decode(key).trim();
            value = decode(value).trim();
            cookieMap[key] = value;
          });
          return cookieMap;
        }
        async setCookie(options) {
          try {
            const encodedKey = encode(options.key);
            const encodedValue = encode(options.value);
            const expires = options.expires ? `; expires=${options.expires.replace("expires=", "")}` : "";
            const path = (options.path || "/").replace("path=", "");
            const domain = options.url != null && options.url.length > 0 ? `domain=${options.url}` : "";
            document.cookie = `${encodedKey}=${encodedValue || ""}${expires}; path=${path}; ${domain};`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async deleteCookie(options) {
          try {
            document.cookie = `${options.key}=; Max-Age=0`;
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearCookies() {
          try {
            const cookies = document.cookie.split(";") || [];
            for (const cookie of cookies) {
              document.cookie = cookie.replace(/^ +/, "").replace(/=.*/, `=;expires=${(/* @__PURE__ */ new Date()).toUTCString()};path=/`);
            }
          } catch (error) {
            return Promise.reject(error);
          }
        }
        async clearAllCookies() {
          try {
            await this.clearCookies();
          } catch (error) {
            return Promise.reject(error);
          }
        }
      };
      CapacitorCookies = registerPlugin("CapacitorCookies", {
        web: () => new CapacitorCookiesPluginWeb()
      });
      readBlobAsBase64 = async (blob) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64String = reader.result;
          resolve(base64String.indexOf(",") >= 0 ? base64String.split(",")[1] : base64String);
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(blob);
      });
      normalizeHttpHeaders = (headers = {}) => {
        const originalKeys = Object.keys(headers);
        const loweredKeys = Object.keys(headers).map((k) => k.toLocaleLowerCase());
        const normalized = loweredKeys.reduce((acc, key, index) => {
          acc[key] = headers[originalKeys[index]];
          return acc;
        }, {});
        return normalized;
      };
      buildUrlParams = (params, shouldEncode = true) => {
        if (!params)
          return null;
        const output = Object.entries(params).reduce((accumulator, entry) => {
          const [key, value] = entry;
          let encodedValue;
          let item;
          if (Array.isArray(value)) {
            item = "";
            value.forEach((str) => {
              encodedValue = shouldEncode ? encodeURIComponent(str) : str;
              item += `${key}=${encodedValue}&`;
            });
            item.slice(0, -1);
          } else {
            encodedValue = shouldEncode ? encodeURIComponent(value) : value;
            item = `${key}=${encodedValue}`;
          }
          return `${accumulator}&${item}`;
        }, "");
        return output.substr(1);
      };
      buildRequestInit = (options, extra = {}) => {
        const output = Object.assign({ method: options.method || "GET", headers: options.headers }, extra);
        const headers = normalizeHttpHeaders(options.headers);
        const type = headers["content-type"] || "";
        if (typeof options.data === "string") {
          output.body = options.data;
        } else if (type.includes("application/x-www-form-urlencoded")) {
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(options.data || {})) {
            params.set(key, value);
          }
          output.body = params.toString();
        } else if (type.includes("multipart/form-data") || options.data instanceof FormData) {
          const form = new FormData();
          if (options.data instanceof FormData) {
            options.data.forEach((value, key) => {
              form.append(key, value);
            });
          } else {
            for (const key of Object.keys(options.data)) {
              form.append(key, options.data[key]);
            }
          }
          output.body = form;
          const headers2 = new Headers(output.headers);
          headers2.delete("content-type");
          output.headers = headers2;
        } else if (type.includes("application/json") || typeof options.data === "object") {
          output.body = JSON.stringify(options.data);
        }
        return output;
      };
      CapacitorHttpPluginWeb = class extends WebPlugin {
        /**
         * Perform an Http request given a set of options
         * @param options Options to build the HTTP request
         */
        async request(options) {
          const requestInit = buildRequestInit(options, options.webFetchExtra);
          const urlParams = buildUrlParams(options.params, options.shouldEncodeUrlParams);
          const url = urlParams ? `${options.url}?${urlParams}` : options.url;
          const response = await fetch(url, requestInit);
          const contentType = response.headers.get("content-type") || "";
          let { responseType = "text" } = response.ok ? options : {};
          if (contentType.includes("application/json")) {
            responseType = "json";
          }
          let data;
          let blob;
          switch (responseType) {
            case "arraybuffer":
            case "blob":
              blob = await response.blob();
              data = await readBlobAsBase64(blob);
              break;
            case "json":
              data = await response.json();
              break;
            case "document":
            case "text":
            default:
              data = await response.text();
          }
          const headers = {};
          response.headers.forEach((value, key) => {
            headers[key] = value;
          });
          return {
            data,
            headers,
            status: response.status,
            url: response.url
          };
        }
        /**
         * Perform an Http GET request given a set of options
         * @param options Options to build the HTTP request
         */
        async get(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "GET" }));
        }
        /**
         * Perform an Http POST request given a set of options
         * @param options Options to build the HTTP request
         */
        async post(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "POST" }));
        }
        /**
         * Perform an Http PUT request given a set of options
         * @param options Options to build the HTTP request
         */
        async put(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "PUT" }));
        }
        /**
         * Perform an Http PATCH request given a set of options
         * @param options Options to build the HTTP request
         */
        async patch(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "PATCH" }));
        }
        /**
         * Perform an Http DELETE request given a set of options
         * @param options Options to build the HTTP request
         */
        async delete(options) {
          return this.request(Object.assign(Object.assign({}, options), { method: "DELETE" }));
        }
      };
      CapacitorHttp = registerPlugin("CapacitorHttp", {
        web: () => new CapacitorHttpPluginWeb()
      });
      (function(SystemBarsStyle2) {
        SystemBarsStyle2["Dark"] = "DARK";
        SystemBarsStyle2["Light"] = "LIGHT";
        SystemBarsStyle2["Default"] = "DEFAULT";
      })(SystemBarsStyle || (SystemBarsStyle = {}));
      (function(SystemBarType2) {
        SystemBarType2["StatusBar"] = "StatusBar";
        SystemBarType2["NavigationBar"] = "NavigationBar";
      })(SystemBarType || (SystemBarType = {}));
      SystemBarsPluginWeb = class extends WebPlugin {
        async setStyle() {
          this.unavailable("not available for web");
        }
        async setAnimation() {
          this.unavailable("not available for web");
        }
        async show() {
          this.unavailable("not available for web");
        }
        async hide() {
          this.unavailable("not available for web");
        }
      };
      SystemBars = registerPlugin("SystemBars", {
        web: () => new SystemBarsPluginWeb()
      });
    }
  });

  // node_modules/@capacitor-mlkit/barcode-scanning/dist/esm/definitions.js
  var BarcodeFormat, BarcodeValueType, Resolution, LensFacing, GoogleBarcodeScannerModuleInstallState, AddressType, EmailFormatType, PhoneFormatType, WifiEncryptionType;
  var init_definitions = __esm({
    "node_modules/@capacitor-mlkit/barcode-scanning/dist/esm/definitions.js"() {
      (function(BarcodeFormat2) {
        BarcodeFormat2["Aztec"] = "AZTEC";
        BarcodeFormat2["Codabar"] = "CODABAR";
        BarcodeFormat2["Code39"] = "CODE_39";
        BarcodeFormat2["Code93"] = "CODE_93";
        BarcodeFormat2["Code128"] = "CODE_128";
        BarcodeFormat2["DataMatrix"] = "DATA_MATRIX";
        BarcodeFormat2["Ean8"] = "EAN_8";
        BarcodeFormat2["Ean13"] = "EAN_13";
        BarcodeFormat2["Itf"] = "ITF";
        BarcodeFormat2["Pdf417"] = "PDF_417";
        BarcodeFormat2["QrCode"] = "QR_CODE";
        BarcodeFormat2["UpcA"] = "UPC_A";
        BarcodeFormat2["UpcE"] = "UPC_E";
      })(BarcodeFormat || (BarcodeFormat = {}));
      (function(BarcodeValueType2) {
        BarcodeValueType2["CalendarEvent"] = "CALENDAR_EVENT";
        BarcodeValueType2["ContactInfo"] = "CONTACT_INFO";
        BarcodeValueType2["DriversLicense"] = "DRIVERS_LICENSE";
        BarcodeValueType2["Email"] = "EMAIL";
        BarcodeValueType2["Geo"] = "GEO";
        BarcodeValueType2["Isbn"] = "ISBN";
        BarcodeValueType2["Phone"] = "PHONE";
        BarcodeValueType2["Product"] = "PRODUCT";
        BarcodeValueType2["Sms"] = "SMS";
        BarcodeValueType2["Text"] = "TEXT";
        BarcodeValueType2["Url"] = "URL";
        BarcodeValueType2["Wifi"] = "WIFI";
        BarcodeValueType2["Unknown"] = "UNKNOWN";
      })(BarcodeValueType || (BarcodeValueType = {}));
      (function(Resolution2) {
        Resolution2[Resolution2["640x480"] = 0] = "640x480";
        Resolution2[Resolution2["1280x720"] = 1] = "1280x720";
        Resolution2[Resolution2["1920x1080"] = 2] = "1920x1080";
        Resolution2[Resolution2["3840x2160"] = 3] = "3840x2160";
      })(Resolution || (Resolution = {}));
      (function(LensFacing2) {
        LensFacing2["Front"] = "FRONT";
        LensFacing2["Back"] = "BACK";
      })(LensFacing || (LensFacing = {}));
      (function(GoogleBarcodeScannerModuleInstallState2) {
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["UNKNOWN"] = 0] = "UNKNOWN";
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["PENDING"] = 1] = "PENDING";
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["DOWNLOADING"] = 2] = "DOWNLOADING";
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["CANCELED"] = 3] = "CANCELED";
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["COMPLETED"] = 4] = "COMPLETED";
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["FAILED"] = 5] = "FAILED";
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["INSTALLING"] = 6] = "INSTALLING";
        GoogleBarcodeScannerModuleInstallState2[GoogleBarcodeScannerModuleInstallState2["DOWNLOAD_PAUSED"] = 7] = "DOWNLOAD_PAUSED";
      })(GoogleBarcodeScannerModuleInstallState || (GoogleBarcodeScannerModuleInstallState = {}));
      (function(AddressType2) {
        AddressType2[AddressType2["HOME"] = 0] = "HOME";
        AddressType2[AddressType2["UNKNOWN"] = 1] = "UNKNOWN";
        AddressType2[AddressType2["WORK"] = 2] = "WORK";
      })(AddressType || (AddressType = {}));
      (function(EmailFormatType2) {
        EmailFormatType2[EmailFormatType2["HOME"] = 0] = "HOME";
        EmailFormatType2[EmailFormatType2["UNKNOWN"] = 1] = "UNKNOWN";
        EmailFormatType2[EmailFormatType2["WORK"] = 2] = "WORK";
      })(EmailFormatType || (EmailFormatType = {}));
      (function(PhoneFormatType2) {
        PhoneFormatType2[PhoneFormatType2["FAX"] = 0] = "FAX";
        PhoneFormatType2[PhoneFormatType2["HOME"] = 1] = "HOME";
        PhoneFormatType2[PhoneFormatType2["MOBILE"] = 2] = "MOBILE";
        PhoneFormatType2[PhoneFormatType2["UNKNOWN"] = 3] = "UNKNOWN";
        PhoneFormatType2[PhoneFormatType2["WORK"] = 4] = "WORK";
      })(PhoneFormatType || (PhoneFormatType = {}));
      (function(WifiEncryptionType2) {
        WifiEncryptionType2[WifiEncryptionType2["OPEN"] = 1] = "OPEN";
        WifiEncryptionType2[WifiEncryptionType2["WEP"] = 2] = "WEP";
        WifiEncryptionType2[WifiEncryptionType2["WPA"] = 3] = "WPA";
      })(WifiEncryptionType || (WifiEncryptionType = {}));
    }
  });

  // node_modules/@capacitor-mlkit/barcode-scanning/dist/esm/web.js
  var web_exports = {};
  __export(web_exports, {
    BarcodeScannerWeb: () => BarcodeScannerWeb
  });
  var BarcodeScannerWeb;
  var init_web = __esm({
    "node_modules/@capacitor-mlkit/barcode-scanning/dist/esm/web.js"() {
      init_dist();
      init_definitions();
      BarcodeScannerWeb = class extends WebPlugin {
        constructor() {
          super(...arguments);
          this._isSupported = "BarcodeDetector" in window;
          this.errorVideoElementMissing = "videoElement must be provided.";
          this.errorBlobMissing = "blob must be provided.";
          this.eventBarcodesScanned = "barcodesScanned";
        }
        async startScan(options) {
          if (!this._isSupported) {
            throw this.createUnavailableException();
          }
          if (!(options === null || options === void 0 ? void 0 : options.videoElement)) {
            throw new Error(this.errorVideoElementMissing);
          }
          this.videoElement = options.videoElement;
          this.stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: {
                ideal: (options === null || options === void 0 ? void 0 : options.lensFacing) === LensFacing.Front ? "user" : "environment"
              }
            },
            audio: false
          });
          options.videoElement.srcObject = this.stream;
          await options.videoElement.play();
          const barcodeDetector = new BarcodeDetector();
          this.intervalId = window.setInterval(async () => {
            if (!options.videoElement) {
              return;
            }
            const barcodes = await barcodeDetector.detect(options.videoElement);
            if (barcodes.length === 0) {
              return;
            } else {
              this.handleScannedBarcodes(barcodes);
            }
          }, 500);
        }
        async stopScan() {
          if (!this._isSupported) {
            throw this.createUnavailableException();
          }
          if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = void 0;
          }
          if (this.stream) {
            this.stream.getTracks().forEach((track) => track.stop());
            this.stream = void 0;
          }
          if (this.videoElement) {
            this.videoElement.srcObject = null;
            this.videoElement = void 0;
          }
        }
        async readBarcodesFromImage(options) {
          var _a;
          if (!this._isSupported) {
            throw this.createUnavailableException();
          }
          if (!options.blob) {
            throw new Error(this.errorBlobMissing);
          }
          const formats = (_a = options.formats) === null || _a === void 0 ? void 0 : _a.map((format) => format.toLowerCase());
          const barcodeDetector = new BarcodeDetector((formats === null || formats === void 0 ? void 0 : formats.length) ? { formats } : void 0);
          const imageBitmap = await createImageBitmap(options.blob);
          const detectedBarcodes = await barcodeDetector.detect(imageBitmap);
          return {
            barcodes: this.convertDetectedBarcodesToBarcodes(detectedBarcodes)
          };
        }
        async scan() {
          throw this.createUnimplementedException();
        }
        async isSupported() {
          return { supported: this._isSupported };
        }
        async enableTorch() {
          throw this.createUnimplementedException();
        }
        async disableTorch() {
          throw this.createUnimplementedException();
        }
        async toggleTorch() {
          throw this.createUnimplementedException();
        }
        async isTorchEnabled() {
          throw this.createUnimplementedException();
        }
        async isTorchAvailable() {
          return { available: false };
        }
        async setZoomRatio(_options) {
          throw this.createUnimplementedException();
        }
        async getZoomRatio() {
          throw this.createUnimplementedException();
        }
        async getMinZoomRatio() {
          throw this.createUnimplementedException();
        }
        async getMaxZoomRatio() {
          throw this.createUnimplementedException();
        }
        async openSettings() {
          throw this.createUnimplementedException();
        }
        async isGoogleBarcodeScannerModuleAvailable() {
          throw this.createUnimplementedException();
        }
        async installGoogleBarcodeScannerModule() {
          throw this.createUnimplementedException();
        }
        async checkPermissions() {
          try {
            const result = await navigator.permissions.query({
              name: "camera"
            });
            return {
              camera: result.state
            };
          } catch (error) {
            return {
              camera: "prompt"
            };
          }
        }
        async requestPermissions() {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            stream.getTracks().forEach((track) => track.stop());
            return {
              camera: "granted"
            };
          } catch (error) {
            return {
              camera: "denied"
            };
          }
        }
        createUnavailableException() {
          return new CapacitorException("This plugin method is not available on this platform.", ExceptionCode.Unavailable);
        }
        createUnimplementedException() {
          return new CapacitorException("This method is not implemented on web.", ExceptionCode.Unimplemented);
        }
        handleScannedBarcodes(barcodes) {
          const result = {
            barcodes: this.convertDetectedBarcodesToBarcodes(barcodes)
          };
          this.notifyListeners(this.eventBarcodesScanned, result);
        }
        convertDetectedBarcodesToBarcodes(barcodes) {
          return barcodes.map((barcode) => ({
            cornerPoints: [
              [barcode.cornerPoints[0].x, barcode.cornerPoints[0].y],
              [barcode.cornerPoints[1].x, barcode.cornerPoints[1].y],
              [barcode.cornerPoints[2].x, barcode.cornerPoints[2].y],
              [barcode.cornerPoints[3].x, barcode.cornerPoints[3].y]
            ],
            displayValue: barcode.rawValue,
            rawValue: barcode.rawValue,
            format: barcode.format.toUpperCase(),
            valueType: BarcodeValueType.Unknown
          }));
        }
      };
    }
  });

  // node_modules/@capacitor/app/dist/esm/web.js
  var web_exports2 = {};
  __export(web_exports2, {
    AppWeb: () => AppWeb
  });
  var AppWeb;
  var init_web2 = __esm({
    "node_modules/@capacitor/app/dist/esm/web.js"() {
      init_dist();
      AppWeb = class extends WebPlugin {
        constructor() {
          super();
          this.handleVisibilityChange = () => {
            const data = {
              isActive: document.hidden !== true
            };
            this.notifyListeners("appStateChange", data);
            if (document.hidden) {
              this.notifyListeners("pause", null);
            } else {
              this.notifyListeners("resume", null);
            }
          };
          document.addEventListener("visibilitychange", this.handleVisibilityChange, false);
        }
        exitApp() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getInfo() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getLaunchUrl() {
          return { url: "" };
        }
        async getState() {
          return { isActive: document.hidden !== true };
        }
        async minimizeApp() {
          throw this.unimplemented("Not implemented on web.");
        }
        async toggleBackButtonHandler() {
          throw this.unimplemented("Not implemented on web.");
        }
        async getAppLanguage() {
          return {
            value: navigator.language.split("-")[0].toLowerCase()
          };
        }
      };
    }
  });

  // src/native.js
  init_dist();

  // node_modules/@capacitor-mlkit/barcode-scanning/dist/esm/index.js
  init_dist();
  init_definitions();
  var BarcodeScanner = registerPlugin("BarcodeScanner", {
    web: () => Promise.resolve().then(() => (init_web(), web_exports)).then((m) => new m.BarcodeScannerWeb())
  });

  // node_modules/@capacitor/app/dist/esm/index.js
  init_dist();
  var App = registerPlugin("App", {
    web: () => Promise.resolve().then(() => (init_web2(), web_exports2)).then((m) => new m.AppWeb())
  });

  // src/scanner-controller.js
  function createScannerController(scanner2, ui) {
    let session = null;
    return {
      isActive: () => session !== null,
      isShowing: () => Boolean(session == null ? void 0 : session.showing),
      cancel() {
        if (!session) return;
        session.cancelled = true;
        session.finish({ value: null });
      },
      async scan(isKnown) {
        if (session) return null;
        let finish;
        const result = new Promise((resolve) => {
          finish = resolve;
        });
        const current = { finish, handles: [], cancelled: false, showing: false, starting: false, accepted: false };
        session = current;
        try {
          const support = await scanner2.isSupported();
          if (current.cancelled) return null;
          if (!support.supported) throw new Error("This device has no supported camera. Enter the bin code manually.");
          let permission = await scanner2.checkPermissions();
          if (current.cancelled) return null;
          if (permission.camera === "prompt" || permission.camera === "prompt-with-rationale") {
            permission = await scanner2.requestPermissions();
          }
          if (current.cancelled) return null;
          if (permission.camera !== "granted") {
            const error = new Error("Camera access is off. Allow Camera in Android Settings, or enter the bin code manually.");
            error.code = "CAMERA_PERMISSION";
            throw error;
          }
          ui.show();
          current.showing = true;
          current.handles.push(await scanner2.addListener("barcodesScanned", (event) => {
            if (current.cancelled || current.accepted) return;
            const values = (event.barcodes || []).map((barcode) => (barcode.rawValue || "").trim()).filter(Boolean);
            const matched = values.find(isKnown);
            if (matched) {
              current.accepted = true;
              current.finish({ value: matched });
            } else if (values.length) {
              ui.message(`\u201C${values[0].slice(0, 60)}\u201D is not in this stock list. Scan a location label.`, true);
            }
          }));
          if (current.cancelled) return null;
          current.handles.push(await scanner2.addListener("scanError", (event) => {
            current.finish({ error: new Error(event.message || "The camera could not read barcodes. Close the scanner and try again.") });
          }));
          if (current.cancelled) return null;
          current.starting = true;
          await scanner2.startScan({ lensFacing: "BACK" });
          if (current.cancelled) return null;
          const torch = await scanner2.isTorchAvailable();
          if (current.cancelled) return null;
          ui.torchAvailable(torch.available);
          const outcome = await result;
          if (outcome.error) throw outcome.error;
          return outcome.value;
        } finally {
          current.cancelled = true;
          await Promise.allSettled(current.handles.map((handle) => handle.remove()));
          try {
            if (current.starting) await scanner2.stopScan();
          } finally {
            ui.hide();
            session = null;
          }
        }
      }
    };
  }

  // src/native.js
  var isNative = Capacitor.getPlatform() === "android";
  var StocktakeFiles = registerPlugin("StocktakeFiles");
  var el = (id) => document.getElementById(id);
  var previousFocus;
  var scanner = createScannerController(BarcodeScanner, {
    show() {
      previousFocus = document.activeElement;
      previousFocus == null ? void 0 : previousFocus.blur();
      el("cameraSettingsBtn").hidden = true;
      el("nativeScanMessage").textContent = "Point the camera at a location barcode.";
      el("nativeScanMessage").classList.remove("unknown");
      el("nativeTorchBtn").hidden = true;
      el("nativeTorchBtn").setAttribute("aria-pressed", "false");
      el("nativeTorchBtn").textContent = "Torch off";
      el("nativeScanner").hidden = false;
      document.documentElement.classList.add("native-scanning");
      for (const child of document.body.children) {
        if (child.id !== "nativeScanner" && !["SCRIPT", "STYLE"].includes(child.tagName)) child.inert = true;
      }
      el("nativeCloseBtn").focus({ preventScroll: true });
      SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(console.error);
    },
    hide() {
      document.documentElement.classList.remove("native-scanning");
      el("nativeScanner").hidden = true;
      for (const child of document.body.children) child.inert = false;
      if ((previousFocus == null ? void 0 : previousFocus.tagName) === "BUTTON") previousFocus.focus({ preventScroll: true });
      if (isNative) SystemBars.setStyle({ style: SystemBarsStyle.Light, bar: SystemBarType.NavigationBar }).catch(console.error);
    },
    message(text, unknown) {
      el("nativeScanMessage").textContent = text;
      el("nativeScanMessage").classList.toggle("unknown", unknown);
    },
    torchAvailable(available) {
      el("nativeTorchBtn").hidden = !available;
    }
  });
  window.PDNative = {
    isNative,
    scanLocation: (isKnown) => scanner.scan(isKnown),
    saveFile: (options) => StocktakeFiles.saveFile(options)
  };
  if (isNative) {
    document.body.classList.add("android-app");
    SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar }).catch(console.error);
    SystemBars.setStyle({ style: SystemBarsStyle.Light, bar: SystemBarType.NavigationBar }).catch(console.error);
    el("nativeCloseBtn").addEventListener("click", () => scanner.cancel());
    el("nativeTorchBtn").addEventListener("click", async () => {
      try {
        await BarcodeScanner.toggleTorch();
        const { enabled } = await BarcodeScanner.isTorchEnabled();
        el("nativeTorchBtn").setAttribute("aria-pressed", String(enabled));
        el("nativeTorchBtn").textContent = enabled ? "Torch on" : "Torch off";
      } catch {
        el("nativeScanMessage").textContent = "Torch is unavailable on this device.";
      }
    });
    el("cameraSettingsBtn").addEventListener("click", async () => {
      try {
        await BarcodeScanner.openSettings();
      } catch {
        alert("Open Android Settings \u2192 Apps \u2192 PD Warehouse Test \u2192 Permissions \u2192 Camera.");
      }
    });
    App.addListener("appStateChange", ({ isActive }) => {
      if (!isActive && scanner.isShowing()) scanner.cancel();
    });
    App.addListener("backButton", () => {
      if (scanner.isActive()) scanner.cancel();
      else if (!window.stockBack?.()) App.minimizeApp();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && scanner.isShowing()) scanner.cancel();
    });
  }
})();
/*! Bundled license information:

@capacitor/core/dist/index.js:
  (*! Capacitor: https://capacitorjs.com/ - MIT License *)
*/
