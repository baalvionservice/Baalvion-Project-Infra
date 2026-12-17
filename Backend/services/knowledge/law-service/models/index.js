'use strict';
const { Sequelize } = require('sequelize');
const { buildPgSsl } = require('@baalvion/auth-node');
const config = require('../config/appConfig');

const sequelize = new Sequelize(config.db.name, config.db.user, config.db.password, {
    host: config.db.host,
    port: config.db.port,
    dialect: 'postgres',
    dialectOptions: { ssl: buildPgSsl() },
    logging: config.env === 'development' ? console.log : false,
    define: {
        underscored: true,
        freezeTableName: true,
    },
});

const db = {};
db.Sequelize = Sequelize;
db.sequelize = sequelize;

db.User         = require('./users')(sequelize, Sequelize.DataTypes);
db.Category     = require('./categories')(sequelize, Sequelize.DataTypes);
db.Subcategory  = require('./subcategories')(sequelize, Sequelize.DataTypes);
db.Article      = require('./articles')(sequelize, Sequelize.DataTypes);
db.State        = require('./states')(sequelize, Sequelize.DataTypes);
db.City         = require('./cities')(sequelize, Sequelize.DataTypes);
db.PracticeArea = require('./practiceAreas')(sequelize, Sequelize.DataTypes);
db.LawyerPracticeArea = require('./lawyerPracticeAreas')(sequelize, Sequelize.DataTypes);
db.VerificationDocument = require('./verificationDocuments')(sequelize, Sequelize.DataTypes);
db.Lawyer       = require('./lawyers')(sequelize, Sequelize.DataTypes);
db.Client       = require('./clients')(sequelize, Sequelize.DataTypes);
db.Case         = require('./cases')(sequelize, Sequelize.DataTypes);
db.CaseNote     = require('./caseNotes')(sequelize, Sequelize.DataTypes);
db.CaseTask     = require('./caseTasks')(sequelize, Sequelize.DataTypes);
db.CaseTimeLog  = require('./caseTimeLogs')(sequelize, Sequelize.DataTypes);
db.Booking      = require('./bookings')(sequelize, Sequelize.DataTypes);
db.Message      = require('./messages')(sequelize, Sequelize.DataTypes);
db.Document     = require('./documents')(sequelize, Sequelize.DataTypes);
db.Payment      = require('./payments')(sequelize, Sequelize.DataTypes);
db.Subscription = require('./subscriptions')(sequelize, Sequelize.DataTypes);
db.Review       = require('./reviews')(sequelize, Sequelize.DataTypes);
db.Notification = require('./notifications')(sequelize, Sequelize.DataTypes);
db.Referral     = require('./referrals')(sequelize, Sequelize.DataTypes);
db.CaseReferral = require('./caseReferrals')(sequelize, Sequelize.DataTypes);
db.LawyerConnection  = require('./lawyerConnections')(sequelize, Sequelize.DataTypes);
db.DiscussionGroup   = require('./discussionGroups')(sequelize, Sequelize.DataTypes);
db.GroupMember       = require('./groupMembers')(sequelize, Sequelize.DataTypes);
db.GroupPost         = require('./groupPosts')(sequelize, Sequelize.DataTypes);
db.AuditLog     = require('./auditLogs')(sequelize, Sequelize.DataTypes);
db.Complaint    = require('./complaints')(sequelize, Sequelize.DataTypes);
db.LawyerLedger = require('./lawyerLedger')(sequelize, Sequelize.DataTypes);
db.Payout       = require('./payouts')(sequelize, Sequelize.DataTypes);
db.Person       = require('./people')(sequelize, Sequelize.DataTypes);
db.PersonPhoto  = require('./personPhotos')(sequelize, Sequelize.DataTypes);
db.PersonLink   = require('./personLinks')(sequelize, Sequelize.DataTypes);
db.CourtProfile  = require('./courtProfiles')(sequelize, Sequelize.DataTypes);
db.CaseProfile   = require('./caseProfiles')(sequelize, Sequelize.DataTypes);
db.EntertainmentEntity = require('./entertainmentEntities')(sequelize, Sequelize.DataTypes);
db.EntityPhoto = require('./entityPhotos')(sequelize, Sequelize.DataTypes);
db.SportsTeam = require('./sportsTeams')(sequelize, Sequelize.DataTypes);
db.SportsCompetition = require('./sportsCompetitions')(sequelize, Sequelize.DataTypes);
db.Topic = require('./topics')(sequelize, Sequelize.DataTypes);
db.HomeWidgetItem = require('./homeWidgetItems')(sequelize, Sequelize.DataTypes);
db.PodcastShow = require('./podcastShows')(sequelize, Sequelize.DataTypes);
db.VideoShow = require('./videoShows')(sequelize, Sequelize.DataTypes);
db.VideoItem = require('./videoItems')(sequelize, Sequelize.DataTypes);
db.ShowParticipant = require('./showParticipants')(sequelize, Sequelize.DataTypes);
db.IngestRun = require('./ingestRuns')(sequelize, Sequelize.DataTypes);
db.MemberFollow       = require('./memberFollows')(sequelize, Sequelize.DataTypes);
db.MemberSavedArticle = require('./memberSavedArticles')(sequelize, Sequelize.DataTypes);
db.NewsletterSubscription = require('./newsletterSubscriptions')(sequelize, Sequelize.DataTypes);

Object.values(db).forEach(model => {
    if (model && model.associate) model.associate(db);
});

module.exports = db;
