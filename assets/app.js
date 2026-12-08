import './styles/app.css';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap';
import './stimulus_bootstrap.js';

import { registerVueControllerComponents } from '@symfony/ux-vue';

import BookingCalendar from './vue/controllers/BookingCalendar.js';
import UserDashboard from './vue/controllers/UserDashboard.js';
import AdminDashboard from './vue/controllers/AdminDashboard.js';
import ContactForm from './vue/controllers/ContactForm.js';
import Inscription from './vue/controllers/Inscription.js';
import ForgotPassword from "./vue/controllers/ForgotPassword.js";
import ActivitiesList from "./vue/controllers/ActivitiesList.js";
import ClientReviews from "./vue/controllers/ClientReviews.js";

registerVueControllerComponents({
    BookingCalendar: BookingCalendar,
    UserDashboard: UserDashboard,
    AdminDashboard: AdminDashboard,
    ContactForm : ContactForm,
    Inscription: Inscription,
    ForgotPassword: ForgotPassword,
    ActivitiesList: ActivitiesList,
    ClientReviews: ClientReviews,
});

console.log('AssetMapper est aux commandes ! 🎉');
