<#import "footer.ftl" as loginFooter>
<#import "theme-resources.ftl" as themeResourceTags>
<#macro mark size>
    <span class="itsc-mark itsc-mark-${size}" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 12h9"/><path d="M10 7l5 5-5 5"/><path d="M19 5v14"/>
        </svg>
    </span>
</#macro>
<#macro lockup>
    <div class="itsc-lockup">
        <@mark size="md"/>
        <div>
            <p class="itsc-product">${msg("itscProductName")}</p>
            <p class="itsc-org">${realm.displayName!''}</p>
        </div>
    </div>
</#macro>
<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false>
<!DOCTYPE html>
<html class="${properties.kcHtmlClass!}" lang="${lang}"<#if realm.internationalizationEnabled> dir="${(locale.rtl)?then('rtl','ltr')}"</#if>>

<head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />

    <#if properties.meta?has_content>
        <#list properties.meta?split(' ') as meta>
            <meta name="${meta?split('==')[0]}" content="${meta?split('==')[1]}"/>
        </#list>
    </#if>
    <title>${title!}</title>
    <#if themeResources?? && themeResources.favicons?has_content>
        <@themeResourceTags.renderFavicons themeResources.favicons url.resourcesPath />
    <#else>
        <link rel="icon" href="${url.resourcesPath}/img/favicon.ico" />
    </#if>
    <#if themeResources?? && themeResources.stylesCommon?has_content>
        <@themeResourceTags.renderStyles themeResources.stylesCommon url.resourcesCommonPath />
    <#elseif properties.stylesCommon?has_content>
        <#list properties.stylesCommon?split(' ') as style>
            <link href="${url.resourcesCommonPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <#if themeResources?? && themeResources.styles?has_content>
        <@themeResourceTags.renderStyles themeResources.styles url.resourcesPath />
    <#elseif properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <#if themeResources?? && themeResources.scripts?has_content>
        <@themeResourceTags.renderScripts themeResources.scripts url.resourcesPath "text/javascript" />
    <#elseif properties.scripts?has_content>
        <#list properties.scripts?split(' ') as script>
            <script src="${url.resourcesPath}/${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="importmap">
        {
            "imports": {
                "rfc4648": "${url.resourcesCommonPath}/vendor/rfc4648/rfc4648.js"
            }
        }
    </script>
    <script src="${url.resourcesPath}/js/menu-button-links.js" type="module"></script>
    <#if scripts??>
        <#list scripts as script>
            <script src="${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <script type="module">
        <#outputformat "JavaScript">
        import { startSessionPolling } from ${(url.resourcesPath + "/js/authChecker.js")?c};

        startSessionPolling(
            ${url.ssoLoginInOtherTabsUrl?c}
        );
        </#outputformat>
    </script>
    <script type="module">
        document.addEventListener("click", (event) => {
            const link = event.target.closest("a[data-once-link]");

            if (!link) {
                return;
            }

            if (link.getAttribute("aria-disabled") === "true") {
                event.preventDefault();
                return;
            }

            const { disabledClass } = link.dataset;

            if (disabledClass) {
                link.classList.add(...disabledClass.trim().split(/\s+/));
            }

            link.setAttribute("role", "link");
            link.setAttribute("aria-disabled", "true");
        });
    </script>
    <#if authenticationSession??>
        <script type="module">
            <#outputformat "JavaScript">
            import { checkAuthSession } from ${(url.resourcesPath + "/js/authChecker.js")?c};

            checkAuthSession(
                ${authenticationSession.authSessionIdHash?c}
            );
            </#outputformat>
        </script>
    </#if>
</head>

<body class="${properties.kcBodyClass!}" data-page-id="login-${pageId}">
<#--
  IT Support Copilot (ITSC) frame for every Keycloak login page, matching the
  app's sign-in layout (frontend/src/components/auth/auth-layout.tsx): a brand
  panel on wide screens and the page's own content in a narrow column. The
  sections Keycloak's templates pass in ("header", "form", "info", ...) are
  rendered exactly where the base theme renders them, so every flow keeps
  working: password, MFA code, MFA setup, errors and required actions.
-->
<div class="itsc-page">
    <aside class="itsc-brand">
        <div class="itsc-backdrop" aria-hidden="true"><div class="itsc-grid"></div><div class="itsc-glow"></div></div>
        <@lockup/>
        <div class="itsc-pitch">
            <#-- Decoration only: bars stand in for text, so nothing is invented (PROJECT_OVERVIEW.md §20.12). -->
            <svg class="itsc-art" aria-hidden="true" viewBox="0 0 440 250" fill="none">
                <rect x="196" y="8" width="196" height="46" rx="16" class="f-bubble"/>
                <rect x="214" y="22" width="132" height="7" rx="3.5" class="f-ink o30"/>
                <rect x="214" y="35" width="88" height="7" rx="3.5" class="f-ink o30"/>
                <rect x="8" y="78" width="36" height="36" rx="10" class="f-terra"/>
                <g transform="translate(14 84)" class="s-white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h9"/><path d="M10 7l5 5-5 5"/><path d="M19 5v14"/>
                </g>
                <rect x="58" y="78" width="236" height="150" rx="16" class="f-surface s-line" stroke-width="1.5"/>
                <rect x="78" y="92" width="44" height="4" rx="2" class="f-terra"/>
                <rect x="126" y="92" width="44" height="4" rx="2" class="f-terra o70"/>
                <rect x="174" y="92" width="44" height="4" rx="2" class="f-line"/>
                <circle cx="88" cy="120" r="8" class="f-ok"/><path d="M84.5 120l2.5 2.5 4.5-5" class="s-white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                <rect x="106" y="116" width="132" height="8" rx="4" class="f-ink o20"/>
                <circle cx="88" cy="150" r="8" class="f-ok"/><path d="M84.5 150l2.5 2.5 4.5-5" class="s-white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                <rect x="106" y="146" width="108" height="8" rx="4" class="f-ink o20"/>
                <circle cx="88" cy="180" r="7" class="f-terra-soft s-terra" stroke-width="2"/>
                <rect x="106" y="176" width="146" height="8" rx="4" class="f-ink o45"/>
                <circle cx="88" cy="210" r="7" class="s-line-strong" stroke-width="2"/>
                <rect x="106" y="206" width="96" height="8" rx="4" class="f-ink o20"/>
                <path d="M294 130 C 320 130 318 102 344 102" class="s-line-strong" stroke-width="1.5" stroke-dasharray="4 4"/>
                <path d="M294 176 C 320 176 318 196 344 196" class="s-line-strong" stroke-width="1.5" stroke-dasharray="4 4"/>
                <rect x="344" y="82" width="88" height="40" rx="12" class="f-ok-soft"/>
                <circle cx="364" cy="102" r="8" class="f-ok"/><path d="M360.5 102l2.5 2.5 4.5-5" class="s-white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                <rect x="378" y="98" width="40" height="8" rx="4" class="f-ok-ink o40"/>
                <rect x="344" y="176" width="88" height="40" rx="12" class="f-terra-soft"/>
                <rect x="356" y="188" width="16" height="16" rx="4" class="s-terra" stroke-width="1.8"/>
                <path d="M360 194h8M360 198h5" class="s-terra" stroke-width="1.6" stroke-linecap="round"/>
                <rect x="378" y="192" width="40" height="8" rx="4" class="f-terra-ink o40"/>
            </svg>
            <p class="itsc-tagline">${msg("itscTagline")}</p>
            <p class="itsc-description">${msg("itscDescription")}</p>
            <ul class="itsc-pills" aria-label="${msg("itscFeaturesLabel")}">
                <li><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>${msg("itscFeatureDescribe")}</li>
                <li><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></svg>${msg("itscFeatureSteps")}</li>
                <li><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M2 21a8 8 0 0 1 13.292-6"/><circle cx="10" cy="8" r="5"/><path d="m16 19 2 2 4-4"/></svg>${msg("itscFeatureHandover")}</li>
            </ul>
        </div>
        <p class="itsc-note">${msg("itscPrototypeNote")}</p>
    </aside>

    <main class="itsc-main">
        <div class="itsc-column">
            <div class="itsc-compact-only"><@lockup/></div>

            <header class="itsc-header">
                <#if realm.internationalizationEnabled && locale.supported?size gt 1>
                    <div id="kc-locale" class="itsc-locale">
                        <div id="kc-locale-dropdown" class="menu-button-links">
                            <button tabindex="1" id="kc-current-locale-link" aria-label="${msg("languages")}" aria-haspopup="true" aria-expanded="false" aria-controls="language-switch1">${locale.current}</button>
                            <ul role="menu" tabindex="-1" aria-labelledby="kc-current-locale-link" aria-activedescendant="" id="language-switch1">
                                <#assign i = 1>
                                <#list locale.supported as l>
                                    <li role="none"><a role="menuitem" id="language-${i}" href="${l.url}">${l.label}</a></li>
                                    <#assign i++>
                                </#list>
                            </ul>
                        </div>
                    </div>
                </#if>
                <#if !(auth?has_content && auth.showUsername() && !auth.showResetCredentials())>
                    <h1 id="kc-page-title"><#nested "header"></h1>
                    <#if displayRequiredFields>
                        <p class="itsc-required"><span class="required">*</span> ${msg("requiredFields")}</p>
                    </#if>
                <#else>
                    <#nested "show-username">
                    <div id="kc-username" class="itsc-attempted">
                        <label id="kc-attempted-username">${auth.attemptedUsername}</label>
                        <a id="reset-login" href="${url.loginRestartFlowUrl}" aria-label="${msg("restartLoginTooltip")}">${msg("restartLoginTooltip")}</a>
                    </div>
                </#if>
            </header>

            <div id="kc-content">
                <#-- App-initiated actions should not see warnings about completing the action during login. -->
                <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                    <div class="${properties.kcAlertClass!} itsc-alert-${message.type}" role="<#if message.type = 'error'>alert<#else>status</#if>">
                        <#if message.type = 'success'><span class="${properties.kcFeedbackSuccessIcon!}" aria-hidden="true"></span></#if>
                        <#if message.type = 'warning'><span class="${properties.kcFeedbackWarningIcon!}" aria-hidden="true"></span></#if>
                        <#if message.type = 'error'><span class="${properties.kcFeedbackErrorIcon!}" aria-hidden="true"></span></#if>
                        <#if message.type = 'info'><span class="${properties.kcFeedbackInfoIcon!}" aria-hidden="true"></span></#if>
                        <span class="${properties.kcAlertTitleClass!}">${kcSanitize(message.summary)?no_esc}</span>
                    </div>
                </#if>

                <#nested "form">

                <#if auth?has_content && auth.showTryAnotherWayLink()>
                    <form id="kc-select-try-another-way-form" action="${url.loginAction}" method="post">
                        <div class="${properties.kcFormGroupClass!}">
                            <input type="hidden" name="tryAnotherWay" value="on"/>
                            <a href="#" id="try-another-way"
                               onclick="document.forms['kc-select-try-another-way-form'].requestSubmit();return false;">${msg("doTryAnotherWay")}</a>
                        </div>
                    </form>
                </#if>

                <#if switchOrganizationEnabled?? && switchOrganizationEnabled>
                    <form id="kc-switch-organization-form" action="${url.loginAction}" method="post">
                        <div class="${properties.kcFormGroupClass!}">
                            <input type="hidden" name="switchOrganization" value="true"/>
                            <a href="#" id="switch-organization"
                               onclick="document.forms['kc-switch-organization-form'].requestSubmit();return false;">${msg("doSwitchOrganization")}</a>
                        </div>
                    </form>
                </#if>

                <#nested "socialProviders">

                <#if displayInfo>
                    <div id="kc-info" class="itsc-info"><#nested "info"></div>
                </#if>
            </div>

            <p class="itsc-help">${msg("itscHelp")}</p>
            <p class="itsc-note itsc-compact-only">${msg("itscPrototypeNote")}</p>
        </div>
    </main>
</div>
<@loginFooter.content/>
</body>
</html>
</#macro>
