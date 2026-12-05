odoo.define("elaf_stock_rebalance_lite.comparison", function (require) {
"use strict";

const core = require("web.core");
const { owlClientAction, rbErrorMessage, rbFormatMoney, rbFormatNumber } = require(
    "elaf_stock_rebalance_lite.dashboard");

const { Component, useState } = owl;
const { onWillStart } = owl.hooks;

class RebalanceComparison extends Component {
    constructor() {
        super(...arguments);
        this.state = useState({ loading: true, error: false, data: null });
        onWillStart(() => this.load());
    }

    async load() {
        this.state.loading = true;
        this.state.error = false;
        try {
            this.state.data = await this.rpc({
                model: "elaf.rebalance.run", method: "get_comparison_data", args: [],
            });
        } catch (error) {
            this.state.error = rbErrorMessage(error);
        } finally {
            this.state.loading = false;
        }
    }

    fmt(value) {
        return rbFormatNumber(value);
    }

    money(value) {
        return rbFormatMoney(value, this.state.data.currency);
    }

    discoverPro() {
        window.open(this.state.data.pro_url, "_blank", "noopener");
    }

    openDashboard() {
        this.trigger("do-action", { action: "elaf_stock_rebalance_lite.action_elaf_rebalance_dashboard" });
    }
}

RebalanceComparison.template = "elaf_stock_rebalance_lite.Comparison";

core.action_registry.add("elaf_rebalance_comparison", owlClientAction(RebalanceComparison));

return { RebalanceComparison };

});
