odoo.define("elaf_stock_rebalance_lite.dashboard", function (require) {
"use strict";

/**
 * Odoo 14 (legacy web client): the OWL 1 components of 15.0 are kept and mounted
 * in a legacy client action (AbstractAction + ComponentWrapper, see owlClientAction).
 * RPCs go through Component.rpc, actions through the legacy 'do-action' event.
 */
const AbstractAction = require("web.AbstractAction");
const core = require("web.core");
const fieldUtils = require("web.field_utils");
const { ComponentWrapper } = require("web.OwlCompatibility");

const _t = core._t;
const { Component, useState } = owl;
const { onWillStart } = owl.hooks;

const MODEL = "elaf.rebalance.run";

function rbFormatFixed(value, digits) {
    return fieldUtils.format.float(value || 0, null, { digits: [16, digits || 0] }) || "0";
}

function rbFormatNumber(value, digits) {
    if (digits === undefined) {
        digits = 2;
    }
    if (value === null || value === undefined || value === false) {
        return "";
    }
    const rounded = Math.round(value * 10 ** digits) / 10 ** digits;
    return rbFormatFixed(rounded, Number.isInteger(rounded) ? 0 : digits);
}

function rbFormatMoney(value, currency) {
    const cur = currency || { symbol: "", position: "after", digits: 2 };
    const digits = cur.digits === undefined || cur.digits === null ? 2 : cur.digits;
    const amount = rbFormatFixed(value || 0, digits);
    return cur.position === "before" ? `${cur.symbol} ${amount}` : `${amount} ${cur.symbol}`;
}

function rbErrorMessage(error) {
    const data = error && (error.message && error.message.data ? error.message.data : error.data);
    return (data && data.message) || (error && typeof error.message === "string" && error.message) ||
        _t("Unknown error");
}

/**
 * Odoo 14 renames the 'tree' view mode to 'list' only for actions loaded through
 * /web/action/load or returned by buttons (web controllers' clean_action); an
 * act_window dict returned by a plain RPC keeps 'tree', which the 14 action manager
 * does not know (it would drop the list and open an empty form). Same fold here.
 */
function rbFixViewModes(action) {
    if (!action || typeof action !== "object" || action.type !== "ir.actions.act_window") {
        return action;
    }
    const fixed = Object.assign({}, action);
    if (fixed.views) {
        fixed.views = fixed.views.map(([id, mode]) => [id, mode === "tree" ? "list" : mode]);
    }
    if (fixed.view_mode) {
        fixed.view_mode = fixed.view_mode.split(",").map((m) => (m === "tree" ? "list" : m)).join(",");
    }
    return fixed;
}

function storageGet(key) {
    try {
        return window.localStorage.getItem(key);
    } catch (_e) {
        return null;
    }
}

function storageSet(key, value) {
    try {
        window.localStorage.setItem(key, value);
    } catch (_e) {
        // storage unavailable (private mode): the banner simply shows again
    }
}

/**
 * Legacy client action that mounts an OWL component (Odoo 14 has no OWL
 * action registry). Notifications are displayed by the widget (props.notify).
 */
function owlClientAction(ComponentClass) {
    return AbstractAction.extend({
        async start() {
            await this._super(...arguments);
            this.component = new ComponentWrapper(this, ComponentClass, {
                notify: (message, type) => this.displayNotification({ title: message, type: type || "info" }),
            });
            // the 'Action' template of AbstractAction: content goes into .o_content
            await this.component.mount(this.el.querySelector(".o_content"));
        },
        on_attach_callback() {
            this._super(...arguments);
            if (this.component) {
                this.component.on_attach_callback();
            }
        },
        on_detach_callback() {
            if (this.component) {
                this.component.on_detach_callback();
            }
            this._super(...arguments);
        },
        destroy() {
            if (this.component) {
                this.component.destroy();
            }
            this._super(...arguments);
        },
    });
}

class RebalanceDashboard extends Component {
    constructor() {
        super(...arguments);
        this.state = useState({
            loading: true,
            error: false,
            data: null,
            runId: false,
            dismissed: {},
        });
        onWillStart(() => this.load());
    }

    get data() {
        return this.state.data;
    }

    get currency() {
        return this.data && this.data.run ? this.data.run.currency : undefined;
    }

    get bannerVisible() {
        const banner = this.data && this.data.banner;
        if (!banner) {
            return false;
        }
        if (banner.key === "exhausted") {
            return true;
        }
        const key = `elaf_rb_banner_${banner.key}`;
        return !this.state.dismissed[banner.key] && !storageGet(key);
    }

    async load() {
        this.state.loading = true;
        this.state.error = false;
        try {
            const filters = this.state.runId ? { run_id: this.state.runId } : {};
            this.state.data = await this.rpc({ model: MODEL, method: "get_dashboard_data", args: [filters] });
            this.state.runId = this.state.data.run ? this.state.data.run.id : false;
        } catch (error) {
            this.state.error = rbErrorMessage(error);
        } finally {
            this.state.loading = false;
        }
    }

    doAction(action) {
        this.trigger("do-action", { action: rbFixViewModes(action) });
    }

    notify(message, type) {
        if (this.props.notify) {
            this.props.notify(message, type);
        }
    }

    fmt(value, digits) {
        return rbFormatNumber(value, digits);
    }

    money(value) {
        return rbFormatMoney(value, this.currency);
    }

    kpiValue(kpi) {
        return kpi.monetary ? this.money(kpi.value) : this.fmt(kpi.value);
    }

    usageBarClass(usage) {
        if (usage.percent >= 100) {
            return "bad";
        }
        return usage.percent >= 80 ? "warn" : "";
    }

    dismissBanner() {
        const banner = this.data.banner;
        this.state.dismissed[banner.key] = true;
        storageSet(`elaf_rb_banner_${banner.key}`, "1");
    }

    onRunChange(ev) {
        this.state.runId = parseInt(ev.target.value) || false;
        this.load();
    }

    openAction(action) {
        if (action) {
            this.doAction(action);
        }
    }

    openRecord(model, id, name) {
        this.doAction({
            type: "ir.actions.act_window",
            name,
            res_model: model,
            res_id: id,
            views: [[false, "form"]],
            target: "current",
        });
    }

    openStat(cell) {
        if (cell) {
            this.openRecord("elaf.rebalance.stat", cell.id, _t("Coverage"));
        }
    }

    openLine(reco) {
        this.openRecord("elaf.rebalance.line", reco.id, _t("Recommendation"));
    }

    openUnits() {
        const kpi = this.data.kpis.find((k) => k.key === "units");
        this.openAction(kpi && kpi.action);
    }

    openRun() {
        if (this.data.run) {
            this.openRecord(MODEL, this.data.run.id, this.data.run.name);
        }
    }

    openRuns() {
        this.doAction("elaf_stock_rebalance_lite.action_elaf_rebalance_run");
    }

    newRun() {
        if (this.data.usage.exhausted) {
            this.openComparison();
            return;
        }
        this.doAction({
            type: "ir.actions.act_window",
            name: _t("New Analysis"),
            res_model: MODEL,
            views: [[false, "form"]],
            target: "current",
        });
    }

    openComparison() {
        this.doAction("elaf_stock_rebalance_lite.action_elaf_rebalance_comparison");
    }

    statusLabel(status) {
        return {
            shortage: _t("Shortage"),
            balanced: _t("Balanced"),
            excess: _t("Excess"),
            inactive: _t("No stock, no demand"),
        }[status];
    }

    cellTitle(cell) {
        if (!cell) {
            return "";
        }
        return _.str.sprintf(_t("Available %(available)s (reserved %(reserved)s), demand %(daily)s/day"), {
            available: this.fmt(cell.available),
            reserved: this.fmt(cell.reserved),
            daily: this.fmt(cell.daily),
        });
    }
}

RebalanceDashboard.template = "elaf_stock_rebalance_lite.Dashboard";

const DashboardAction = owlClientAction(RebalanceDashboard);
core.action_registry.add("elaf_rebalance_dashboard", DashboardAction);

return {
    RebalanceDashboard,
    DashboardAction,
    owlClientAction,
    rbErrorMessage,
    rbFormatMoney,
    rbFormatNumber,
};

});
